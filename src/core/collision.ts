// ==========================================
// EduRoboSim — 3D Collision Detection System
// Pure math functions for 3D OBB/AABB collision
// ==========================================

import { ObjectType, SensorRay } from "../types";
import type { LevelObject, CollisionObstacle, TriggerZone } from "../types";
import { SENSOR_RING_RADIUS, SENSOR_ANGLE_OFFSETS_DEG } from "./sensorConfig";
import { generateRampTriangles, transformTrianglesToWorld, rayVsTriangle } from "./math3d";

// ==========================================
// Constants
// ==========================================

/** Robot half-width in X (meters) — matches body boxGeometry width 0.6 */
const ROBOT_HALF_WIDTH = 0.3;

/** Robot half-depth in Z (meters) — matches body boxGeometry depth 0.8 */
const ROBOT_HALF_DEPTH = 0.4;

/** Maximum ultrasonic sensor range (meters) */
const MAX_SENSOR_RANGE = 4.0;

/** Collision resolution iterations (handles multiple simultaneous contacts) */
const COLLISION_ITERATIONS = 3;

// ==========================================
// Conversion: Level Objects → Collision Data
// ==========================================

/**
 * Convert level objects to collision obstacles.
 * Excludes floors, triggers, and start markers.
 */
export function levelObjectsToObstacles(objects: LevelObject[]): CollisionObstacle[] {
  const obstacles: CollisionObstacle[] = [];

  for (const obj of objects) {
    if (obj.type === ObjectType.Trigger) continue;
    if (obj.type === ObjectType.Start) continue;

    const centerY = obj.type === ObjectType.Floor ? obj.position.y : obj.position.y + obj.size.height / 2;
    let triangles = undefined;
    
    if (obj.type === ObjectType.Ramp) {
      const localTris = generateRampTriangles(obj.size.width, obj.size.height, obj.size.depth);
      triangles = transformTrianglesToWorld(localTris, obj.position.x, centerY, obj.position.z, obj.rotation.y);
    }

    obstacles.push({
      id: obj.id,
      type: obj.type,
      x: obj.position.x,
      y: centerY,
      z: obj.position.z,
      halfSizeX: obj.size.width / 2,
      halfSizeY: obj.size.height / 2,
      halfSizeZ: obj.size.depth / 2,
      rotationY: obj.rotation.y,
      triangles,
      color: obj.color
    });
  }

  return obstacles;
}

/**
 * Convert level objects to trigger zones (circular).
 */
export function levelObjectsToTriggers(objects: LevelObject[]): TriggerZone[] {
  const triggers: TriggerZone[] = [];

  for (const obj of objects) {
    if (obj.type !== ObjectType.Trigger) continue;

    triggers.push({
      id: obj.id,
      x: obj.position.x,
      z: obj.position.z,
      radius: obj.size.width / 2,
      triggerAction: obj.triggerAction,
      requiredStationaryTime: obj.requiredStationaryTime,
    });
  }

  return triggers;
}

// ==========================================
// Core Collision Resolution
// ==========================================

export interface CollisionResult {
  x: number;
  y: number;
  z: number;
  collided: boolean;
}

const MAX_STEP_HEIGHT = 0.05;

/**
 * Computes the maximum height of any obstacle directly under the (x, z) coordinates.
 * Shoots a ray down from y=10.0.
 */
function computeGroundHeightAt(x: number, z: number, robotRotation: number, currentBaseY: number, obstacles: CollisionObstacle[]): number {
  let maxY = 0;

  // We sample multiple points across the robot's footprint to find the highest ground it's standing on.
  const cosR = Math.cos(robotRotation);
  const sinR = Math.sin(robotRotation);
  
  const samplePoints = [
    { x: 0, z: 0 },
    { x: -ROBOT_HALF_WIDTH, z: -ROBOT_HALF_DEPTH },
    { x: ROBOT_HALF_WIDTH, z: -ROBOT_HALF_DEPTH },
    { x: -ROBOT_HALF_WIDTH, z: ROBOT_HALF_DEPTH },
    { x: ROBOT_HALF_WIDTH, z: ROBOT_HALF_DEPTH },
    { x: 0, z: -ROBOT_HALF_DEPTH },
    { x: 0, z: ROBOT_HALF_DEPTH },
    { x: -ROBOT_HALF_WIDTH, z: 0 },
    { x: ROBOT_HALF_WIDTH, z: 0 }
  ];

  for (const obs of obstacles) {
    for (const pt of samplePoints) {
      const ptWorldX = x + pt.x * cosR + pt.z * sinR;
      const ptWorldZ = z - pt.x * sinR + pt.z * cosR;

      // Start ray high enough above any possible obstacle
      const rayStartX = ptWorldX;
      const rayStartY = 10.0;
      const rayStartZ = ptWorldZ;

      const dist = rayVsOrientedBox3D(rayStartX, rayStartY, rayStartZ, 0, -1, 0, obs);
      if (dist >= 0 && dist <= 10.0) {
        const hitY = rayStartY - dist;
        // Anti-teleportation check: only snap to planes we can step onto or fall onto!
        // Floor objects are exempted from the strict step-height check because they represent 
        // the base ground of the level.
        const isFloor = obs.type === ObjectType.Floor;
        if (hitY > maxY && (isFloor || hitY <= currentBaseY + MAX_STEP_HEIGHT)) {
          maxY = hitY;
        }
      }
    }
  }
  return maxY;
}

/**
 * Resolve collisions between the robot and all obstacles.
 * Uses oriented bounding box (OBB) collision with minimum-penetration push-out in XZ.
 * Ignores obstacles that do not intersect in the Y axis.
 * Runs multiple iterations to handle simultaneous contacts.
 */
export function resolveCollisions(
  desiredX: number,
  desiredY: number,
  desiredZ: number,
  robotHalfHeight: number,
  robotRotation: number,
  obstacles: CollisionObstacle[]
): CollisionResult {
  if (obstacles.length === 0) {
    return { x: desiredX, y: desiredY, z: desiredZ, collided: false };
  }

  let x = desiredX;
  let z = desiredZ;
  let currentBaseY = desiredY - robotHalfHeight;
  let anyCollided = false;

  for (let iter = 0; iter < COLLISION_ITERATIONS; iter++) {
    let iterCollided = false;

    // Fallback to normal XZ push-out for obstacles
    for (const obs of obstacles) {
      // Compute robot's actual center Y
      const robotY = currentBaseY + robotHalfHeight;
      const result = resolveSingleCollision(x, robotY, z, robotHalfHeight, robotRotation, obs);
      if (result.collided) {
        x = result.x;
        z = result.z;
        iterCollided = true;
        anyCollided = true;
      }
    }

    if (!iterCollided) break;
  }

  // Final base Y computation
  const finalGroundY = computeGroundHeightAt(x, z, robotRotation, currentBaseY, obstacles);
  // Optional: smooth landing or falling could be implemented here. For now, strict adherence:
  const nextY = finalGroundY + robotHalfHeight;

  return { x, y: nextY, z, collided: anyCollided };
}

/**
 * Resolve collision between robot and a single oriented obstacle.
 */
function resolveSingleCollision(
  robotX: number,
  robotY: number,
  robotZ: number,
  robotHalfHeight: number,
  robotRotation: number,
  obs: CollisionObstacle
): { x: number; z: number; collided: boolean } {
  // Transform robot position into obstacle's local frame.
  // Three.js rotation.y is a Y-axis rotation (XZ plane), which uses this matrix:
  //   world-to-local (rotate by -θ):  [cos θ   -sin θ] [dx]
  //                                   [sin θ    cos θ] [dz]
  const dx = robotX - obs.x;
  const dz = robotZ - obs.z;
  const cosR = Math.cos(obs.rotationY);
  const sinR = Math.sin(obs.rotationY);
  const localX = dx * cosR - dz * sinR;
  const localZ = dx * sinR + dz * cosR;

  // Robot heading in obstacle's local frame
  const localHeading = robotRotation - obs.rotationY;
  const cosH = Math.abs(Math.cos(localHeading));
  const sinH = Math.abs(Math.sin(localHeading));

  // Robot AABB envelope in local frame (rotated rectangle projected onto axes)
  const robotHalfX = cosH * ROBOT_HALF_WIDTH + sinH * ROBOT_HALF_DEPTH;
  const robotHalfZ = sinH * ROBOT_HALF_WIDTH + cosH * ROBOT_HALF_DEPTH;

  // AABB overlap test
  const overlapX = robotHalfX + obs.halfSizeX - Math.abs(localX);
  const overlapZ = robotHalfZ + obs.halfSizeZ - Math.abs(localZ);
  const overlapY = robotHalfHeight + obs.halfSizeY - Math.abs(robotY - obs.y);

  if (overlapX <= 0 || overlapZ <= 0 || overlapY <= 0) {
    return { x: robotX, z: robotZ, collided: false };
  }

  // Floors and Lines are only used for ground height/color, not for XZ collisions
  if (obs.type === ObjectType.Floor || obs.type === ObjectType.Line) {
    return { x: robotX, z: robotZ, collided: false };
  }

  // STEP OVER / RAMP LOGIC
  // If this obstacle is a ramp and our center is over it, or its top is lower than step height, we don't push out.
  // First, check if it's a simple step (overall box height is low enough)
  const obsMaxY = obs.y + obs.halfSizeY;
  const currentBaseY = robotY - robotHalfHeight;
  if (obsMaxY <= currentBaseY + MAX_STEP_HEIGHT) {
    return { x: robotX, z: robotZ, collided: false }; // Step over
  }

  // If it has triangles (Ramp), we check the height precisely over the robot's footprint
  if (obs.triangles && obs.triangles.length > 0) {
    // Sample points around the robot to see if any part of the footprint hits a tall wall of the mesh
    const ptsCosR = Math.cos(robotRotation);
    const ptsSinR = Math.sin(robotRotation);
    
    // We only need to check the front/back/sides to see if we're hitting a wall.
    // If the height difference at ANY point is > MAX_STEP_HEIGHT, we collide.
    const samplePoints = [
      { x: -ROBOT_HALF_WIDTH, z: -ROBOT_HALF_DEPTH },
      { x: ROBOT_HALF_WIDTH, z: -ROBOT_HALF_DEPTH },
      { x: -ROBOT_HALF_WIDTH, z: ROBOT_HALF_DEPTH },
      { x: ROBOT_HALF_WIDTH, z: ROBOT_HALF_DEPTH },
      { x: 0, z: -ROBOT_HALF_DEPTH },
      { x: 0, z: ROBOT_HALF_DEPTH },
      { x: -ROBOT_HALF_WIDTH, z: 0 },
      { x: ROBOT_HALF_WIDTH, z: 0 }
    ];

    let canStepOver = true;
    for (const pt of samplePoints) {
      const ptWorldX = robotX + pt.x * ptsCosR + pt.z * ptsSinR;
      const ptWorldZ = robotZ - pt.x * ptsSinR + pt.z * ptsCosR;
      
      let highestHitForPt = 0;
      for (const tri of obs.triangles) {
        const dist = rayVsTriangle(ptWorldX, 10.0, ptWorldZ, 0, -1, 0, tri);
        if (dist >= 0 && dist <= 10.0) {
          const y = 10.0 - dist;
          if (y > highestHitForPt) highestHitForPt = y;
        }
      }

      // If at this corner, the mesh is higher than we can step up, it's a collision
      if (highestHitForPt > currentBaseY + MAX_STEP_HEIGHT) {
        canStepOver = false;
        break;
      }
    }

    if (canStepOver) {
      return { x: robotX, z: robotZ, collided: false };
    }
  }

  // Push out along minimum penetration axis (produces wall sliding)
  let pushLocalX: number;
  let pushLocalZ: number;

  if (overlapX < overlapZ) {
    pushLocalX = Math.sign(localX) * overlapX;
    pushLocalZ = 0;
  } else {
    pushLocalX = 0;
    pushLocalZ = Math.sign(localZ) * overlapZ;
  }

  // If robot is exactly centered on obstacle, push in +X
  if (pushLocalX === 0 && pushLocalZ === 0) {
    pushLocalX = overlapX;
  }

  // Rotate push vector back to world frame.
  // Three.js Y-axis rotation local-to-world (rotate by +θ):
  //   [cos θ    sin θ] [pushLocalX]
  //   [-sin θ   cos θ] [pushLocalZ]
  // cosR/sinR already computed above
  const pushWorldX = pushLocalX * cosR + pushLocalZ * sinR;
  const pushWorldZ = -pushLocalX * sinR + pushLocalZ * cosR;

  return {
    x: robotX + pushWorldX,
    z: robotZ + pushWorldZ,
    collided: true,
  };
}

// ==========================================
// Tilt / Slope adaptation
// ==========================================

export interface TiltResult {
  pitch: number;
  roll: number;
}

/**
 * Calculates visual pitch and roll by taking 4 height samples around the robot's boundary.
 */
export function computeRobotTilt(
  x: number,
  z: number,
  robotRotation: number,
  currentBaseY: number,
  obstacles: CollisionObstacle[]
): TiltResult {
  const cosR = Math.cos(robotRotation);
  const sinR = Math.sin(robotRotation);

  // Helper single-point raycast
  const getHeightAt = (offsetX: number, offsetZ: number) => {
    const ptWorldX = x + offsetX * cosR + offsetZ * sinR;
    const ptWorldZ = z - offsetX * sinR + offsetZ * cosR;
    
    let y = 0;
    for (const obs of obstacles) {
      const dist = rayVsOrientedBox3D(ptWorldX, 10.0, ptWorldZ, 0, -1, 0, obs);
      if (dist >= 0 && dist <= 10.0) {
        const hitY = 10.0 - dist;
        if (hitY > y && hitY <= currentBaseY + MAX_STEP_HEIGHT) {
          y = hitY;
        }
      }
    }
    return y;
  };

  const frontY = Math.max(getHeightAt(-ROBOT_HALF_WIDTH/2, -ROBOT_HALF_DEPTH), getHeightAt(ROBOT_HALF_WIDTH/2, -ROBOT_HALF_DEPTH));
  const backY = Math.max(getHeightAt(-ROBOT_HALF_WIDTH/2, ROBOT_HALF_DEPTH), getHeightAt(ROBOT_HALF_WIDTH/2, ROBOT_HALF_DEPTH));
  
  const leftY = Math.max(getHeightAt(-ROBOT_HALF_WIDTH, -ROBOT_HALF_DEPTH/2), getHeightAt(-ROBOT_HALF_WIDTH, ROBOT_HALF_DEPTH/2));
  const rightY = Math.max(getHeightAt(ROBOT_HALF_WIDTH, -ROBOT_HALF_DEPTH/2), Math.max(getHeightAt(ROBOT_HALF_WIDTH, ROBOT_HALF_DEPTH/2)));

  // front is -Z
  // if front is higher than back, nose goes UP. 
  // Rotating around X axis positively generally turns +Y towards +Z, so nose (-Z) goes UP (+Y) ? 
  // Wait, if pitch is rotating around X: 
  // A positive angle means nose(-Z) tilts UP.
  let pitch = Math.atan2(frontY - backY, ROBOT_HALF_DEPTH * 2);
  
  // Right is +X, Left is -X
  // If left side is higher than right, we need NEGATIVE roll (to lift left).
  // Positive rotation around Z means +X goes to +Y (Right side lifts).
  // So roll = atan2(rightY - leftY, width).
  let roll = Math.atan2(rightY - leftY, ROBOT_HALF_WIDTH * 2);

  // Overhang / Cliff detection:
  // If the sampled height at any tip of the robot is vastly lower/higher than the robot's current base,
  // it implies the robot is hanging off a cliff or hitting a vertical wall. 
  // We zero out the tilt so it doesn't do a smooth nose-dive while hovering in the air.
  const MAX_TILT_DROP = 0.4; // Max allowed altitude difference from base (handles 0.5 slope ramps nicely)
  if (Math.abs(frontY - currentBaseY) > MAX_TILT_DROP || Math.abs(backY - currentBaseY) > MAX_TILT_DROP) {
    pitch = 0;
  }
  if (Math.abs(leftY - currentBaseY) > MAX_TILT_DROP || Math.abs(rightY - currentBaseY) > MAX_TILT_DROP) {
    roll = 0;
  }

  return { pitch, roll };
}

// ==========================================
// Math / Rotation Helpers
// ==========================================

export function applyEulerYXZ(x: number, y: number, z: number, pitch: number, yaw: number, roll: number) {
  const c1 = Math.cos(yaw), s1 = Math.sin(yaw);
  const c2 = Math.cos(pitch), s2 = Math.sin(pitch);
  const c3 = Math.cos(roll), s3 = Math.sin(roll);

  const m11 = c1 * c3 + s1 * s2 * s3;
  const m12 = c3 * s1 * s2 - c1 * s3;
  const m13 = c2 * s1;
  const m21 = c2 * s3;
  const m22 = c2 * c3;
  const m23 = -s2;
  const m31 = c1 * s2 * s3 - c3 * s1;
  const m32 = c1 * c3 * s2 + s1 * s3;
  const m33 = c1 * c2;

  return {
    x: m11 * x + m12 * y + m13 * z,
    y: m21 * x + m22 * y + m23 * z,
    z: m31 * x + m32 * y + m33 * z
  };
}

// ==========================================
// Ultrasonic Sensor (Raycast)
// ==========================================

/**
 * Compute sensor rays with start/end points.
 * This is the SINGLE SOURCE OF TRUTH for both physics and visualization.
 *
 * @param robotX - Robot center X coordinate
 * @param robotZ - Robot center Z coordinate
 * @param robotRotation - Robot yaw in radians (0 = facing -Z)
 * @param obstacles - Collision obstacles in the scene
 * @param sensorY - Height (Y) of the sensor ring above ground (meters)
 * @param pitch - Visually calculated robot pitch
 * @param roll - Visually calculated robot roll
 * @returns Array of 8 sensor rays with full 3D coordinates
 */
export function computeSensorRays(
  robotX: number,
  robotZ: number,
  robotRotation: number,
  obstacles: CollisionObstacle[],
  sensorY: number,
  pitch: number = 0,
  roll: number = 0
): SensorRay[] {
  const rays: SensorRay[] = [];

  for (const angleDeg of SENSOR_ANGLE_OFFSETS_DEG) {
    const angleRad = (angleDeg * Math.PI) / 180;
    
    // Local unrotated vector (Yaw=0 means facing -Z, Yaw=+Angle is rotation from forward)
    // Forward is (0, 0, -1). If angleRad is + (left), it rotates CCW viewing from top.
    const lx = Math.sin(angleRad + Math.PI);
    const lz = Math.cos(angleRad + Math.PI);

    // Apply 3D rotation to the local direction vector
    const dir = applyEulerYXZ(lx, 0, lz, pitch, robotRotation, roll);

    // Apply 3D rotation to the local starting position of the sensor ring
    const relStart = applyEulerYXZ(lx * SENSOR_RING_RADIUS, 0, lz * SENSOR_RING_RADIUS, pitch, robotRotation, roll);

    const startX = robotX + relStart.x;
    const startY = sensorY + relStart.y;
    const startZ = robotZ + relStart.z;

    let minDist = MAX_SENSOR_RANGE;
    if (obstacles.length > 0) {
      for (const obs of obstacles) {
        const dist = rayVsOrientedBox3D(startX, startY, startZ, dir.x, dir.y, dir.z, obs);
        if (dist >= 0 && dist < minDist) {
          minDist = dist;
        }
      }
    }

    rays.push({
      startX,
      startY,
      startZ,
      endX: startX + dir.x * minDist,
      endY: startY + dir.y * minDist,
      endZ: startZ + dir.z * minDist,
      distance: minDist,
    });
  }

  // Debug output: log sensor data once per second to console
  if (obstacles.length > 0) {
    const now = Date.now();
    if (now - (computeSensorRays as { _lastLog?: number })._lastLog! > 1000) {
      (computeSensorRays as { _lastLog?: number })._lastLog = now;
      const SENSOR_NAMES = ["front", "front_left", "left", "back_left", "back", "back_right", "right", "front_right"];
      const rotDeg = ((robotRotation * 180) / Math.PI).toFixed(1);
      console.group(`[Sensor Debug] robot=(${robotX.toFixed(3)}, ${robotZ.toFixed(3)}) rot=${rotDeg}°`);
      for (let i = 0; i < rays.length; i++) {
        const r = rays[i];
        console.log(
          `[${i}] ${SENSOR_NAMES[i].padEnd(12)} | start=(${r.startX.toFixed(3)}, ${r.startZ.toFixed(3)}) | end=(${r.endX.toFixed(3)}, ${r.endZ.toFixed(3)}) | dist=${r.distance.toFixed(3)}m`
        );
      }
      console.groupEnd();
    }
  }

  return rays;
}

/**
 * Compute distances from 8 sensors arranged in a circle around the robot.
 * Backward compat wrapper around computeSensorRays.
 * Note: sensorY does not affect distance calculations; using 0.
 */
export function computeAllSensorDistances(
  robotX: number,
  robotZ: number,
  robotRotation: number,
  obstacles: CollisionObstacle[]
): number[] {
  return computeSensorRays(robotX, robotZ, robotRotation, obstacles, 0).map((r) => r.distance);
}

/**
 * Compute distance from robot's front sensor to nearest obstacle.
 * Backward compat wrapper around computeAllSensorDistances.
 */
export function computeSensorDistance(
  robotX: number,
  robotZ: number,
  robotRotation: number,
  obstacles: CollisionObstacle[]
): number {
  return computeSensorRays(robotX, robotZ, robotRotation, obstacles, 0)[0].distance;
}

/**
 * Ray vs oriented 3D Box intersection.
 * Returns distance to hit, or -1 if no hit.
 */
export function rayVsOrientedBox3D(
  originX: number,
  originY: number,
  originZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  obs: CollisionObstacle
): number {
  // Transform ray into obstacle's local frame.
  // Three.js Y-axis rotation world-to-local (rotate by -θ):
  //   [cos θ   -sin θ] [dx]
  //   [sin θ    cos θ] [dz]
  const dx = originX - obs.x;
  const dz = originZ - obs.z;

  const cosR = Math.cos(obs.rotationY);
  const sinR = Math.sin(obs.rotationY);

  const localOx = dx * cosR - dz * sinR;
  const localOz = dx * sinR + dz * cosR;
  const localDx = dirX * cosR - dirZ * sinR;
  const localDz = dirX * sinR + dirZ * cosR;

  // Slab method: ray-AABB intersection
  let tMin = -Infinity;
  let tMax = Infinity;

  // X axis
  if (Math.abs(localDx) < 1e-8) {
    if (Math.abs(localOx) > obs.halfSizeX) return -1;
  } else {
    const t1 = (-obs.halfSizeX - localOx) / localDx;
    const t2 = (obs.halfSizeX - localOx) / localDx;
    const tNear = Math.min(t1, t2);
    const tFar = Math.max(t1, t2);
    tMin = Math.max(tMin, tNear);
    tMax = Math.min(tMax, tFar);
    if (tMin > tMax) return -1;
  }

  // Z axis
  if (Math.abs(localDz) < 1e-8) {
    if (Math.abs(localOz) > obs.halfSizeZ) return -1;
  } else {
    const t1 = (-obs.halfSizeZ - localOz) / localDz;
    const t2 = (obs.halfSizeZ - localOz) / localDz;
    const tNear = Math.min(t1, t2);
    const tFar = Math.max(t1, t2);
    tMin = Math.max(tMin, tNear);
    tMax = Math.min(tMax, tFar);
    if (tMin > tMax) return -1;
  }

  // Y axis
  const localOy = originY - obs.y;
  if (Math.abs(dirY) < 1e-8) {
    if (Math.abs(localOy) > obs.halfSizeY) return -1;
  } else {
    const t1 = (-obs.halfSizeY - localOy) / dirY;
    const t2 = (obs.halfSizeY - localOy) / dirY;
    const tNear = Math.min(t1, t2);
    const tFar = Math.max(t1, t2);
    tMin = Math.max(tMin, tNear);
    tMax = Math.min(tMax, tFar);
    if (tMin > tMax) return -1;
  }

  // Box intersection fails
  if (tMax < 0) return -1;
  const aabbDistance = tMin >= 0 ? tMin : tMax;

  // If the object has fine-grained triangles, verify against them
  if (obs.triangles && obs.triangles.length > 0) {
    let closestTriDist = Infinity;
    for (const tri of obs.triangles) {
      const dist = rayVsTriangle(originX, originY, originZ, dirX, dirY, dirZ, tri);
      if (dist >= 0 && dist < closestTriDist) {
        closestTriDist = dist;
      }
    }
    return closestTriDist === Infinity ? -1 : closestTriDist;
  }

  // Otherwise fallback to AABB distance
  return aabbDistance;
}

// ==========================================
// Trigger Detection
// ==========================================

/**
 * Check if robot overlaps any trigger zone.
 * Returns the trigger ID if overlapping, null otherwise.
 */
export function checkTriggerOverlap(
  robotX: number,
  robotZ: number,
  triggers: TriggerZone[]
): string | null {
  // Robot effective radius for circle-circle test
  const robotRadius = Math.sqrt(
    ROBOT_HALF_WIDTH * ROBOT_HALF_WIDTH +
    ROBOT_HALF_DEPTH * ROBOT_HALF_DEPTH
  );

  for (const trigger of triggers) {
    const dx = robotX - trigger.x;
    const dz = robotZ - trigger.z;
    const distSq = dx * dx + dz * dz;
    const combinedRadius = robotRadius + trigger.radius;

    if (distSq <= combinedRadius * combinedRadius) {
      return trigger.id;
    }
  }

  return null;
}

// ==========================================
// Delta Clamping
// ==========================================

/**
 * Clamp delta time to prevent tunneling through thin walls.
 * Returns the clamped delta value (max 0.05s = 20 FPS minimum).
 */
export function clampDelta(delta: number): number {
  return Math.min(delta, 0.05);
}

// ==========================================
// Line Sensor Detection
// ==========================================

/**
 * Converts a hex color string to brightness (0.0 to 1.0).
 * Handles #RRGGBB and #RGB formats.
 */
function colorToBrightness(color: string): number {
  let hex = color.replace("#", "");
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  
  const r = parseInt(hex.substring(0, 2), 16) / 255;
  const g = parseInt(hex.substring(2, 4), 16) / 255;
  const b = parseInt(hex.substring(4, 6), 16) / 255;
  
  // Standard relative luminance formula
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Samples the "floor color" at the robot's front sensor position.
 * The sensor is located 0.45m ahead of the robot center.
 */
export function getLineSensorValue(
  robotX: number,
  robotZ: number,
  robotRotation: number,
  obstacles: CollisionObstacle[],
  sensorOffsetX: number = 0,
  sensorOffsetZ: number = -0.4
): number {
  // Direction is -Z when rotation=0.
  const cosR = Math.cos(robotRotation);
  const sinR = Math.sin(robotRotation);
  
  const worldX = robotX + sensorOffsetX * cosR + sensorOffsetZ * sinR;
  const worldZ = robotZ - sensorOffsetX * sinR + sensorOffsetZ * cosR;
  
  let topBrightness = 1.0; // Default floor is white
  let maxHitY = -Infinity;

  for (const obs of obstacles) {
    // Only Line and Floor objects contribute to "floor color"
    // We check overlap in XZ for the sensor point
    const dx = worldX - obs.x;
    const dz = worldZ - obs.z;
    const cosO = Math.cos(obs.rotationY);
    const sinO = Math.sin(obs.rotationY);
    
    const localX = dx * cosO - dz * sinO;
    const localZ = dx * sinO + dz * cosO;
    
    if (Math.abs(localX) <= obs.halfSizeX && Math.abs(localZ) <= obs.halfSizeZ) {
      // Hit! Find the top-most object at this point
      const topY = obs.y + obs.halfSizeY;
      if (topY > maxHitY) {
        maxHitY = topY;
        if (obs.color) {
          topBrightness = colorToBrightness(obs.color);
        } else {
          // Default for floor if no color is specified
          topBrightness = obs.type === ObjectType.Floor ? 1.0 : 0.0;
        }
      }
    }
  }

  return topBrightness;
}
