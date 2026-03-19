// ==========================================
// EduRoboSim — 2D Collision Detection System
// Pure math functions for XZ-plane collision
// ==========================================

import { ObjectType, SensorRay } from "../types";
import type { LevelObject, CollisionObstacle, TriggerZone } from "../types";
import { SENSOR_RING_RADIUS, SENSOR_ANGLE_OFFSETS_DEG } from "./sensorConfig";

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
    if (obj.type === ObjectType.Floor) continue;
    if (obj.type === ObjectType.Trigger) continue;
    if (obj.type === ObjectType.Start) continue;

    obstacles.push({
      id: obj.id,
      x: obj.position.x,
      z: obj.position.z,
      halfSizeX: obj.size.width / 2,
      halfSizeZ: obj.size.depth / 2,
      rotationY: obj.rotation.y,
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
    });
  }

  return triggers;
}

// ==========================================
// Core Collision Resolution
// ==========================================

export interface CollisionResult {
  x: number;
  z: number;
  collided: boolean;
}

/**
 * Resolve collisions between the robot and all obstacles.
 * Uses oriented bounding box (OBB) collision with minimum-penetration push-out.
 * Runs multiple iterations to handle simultaneous contacts.
 */
export function resolveCollisions(
  desiredX: number,
  desiredZ: number,
  robotRotation: number,
  obstacles: CollisionObstacle[]
): CollisionResult {
  if (obstacles.length === 0) {
    return { x: desiredX, z: desiredZ, collided: false };
  }

  let x = desiredX;
  let z = desiredZ;
  let anyCollided = false;

  for (let iter = 0; iter < COLLISION_ITERATIONS; iter++) {
    let iterCollided = false;

    for (const obs of obstacles) {
      const result = resolveSingleCollision(x, z, robotRotation, obs);
      if (result.collided) {
        x = result.x;
        z = result.z;
        iterCollided = true;
        anyCollided = true;
      }
    }

    // If no collisions this iteration, we're done
    if (!iterCollided) break;
  }

  return { x, z, collided: anyCollided };
}

/**
 * Resolve collision between robot and a single oriented obstacle.
 */
function resolveSingleCollision(
  robotX: number,
  robotZ: number,
  robotRotation: number,
  obs: CollisionObstacle
): CollisionResult {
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

  if (overlapX <= 0 || overlapZ <= 0) {
    return { x: robotX, z: robotZ, collided: false };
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
 * @returns Array of 8 sensor rays with full 3D coordinates
 */
export function computeSensorRays(
  robotX: number,
  robotZ: number,
  robotRotation: number,
  obstacles: CollisionObstacle[],
  sensorY: number
): SensorRay[] {
  const baseHeading = robotRotation + Math.PI; // robot faces -Z
  const rays: SensorRay[] = [];

  for (const angleDeg of SENSOR_ANGLE_OFFSETS_DEG) {
    const angleRad = (angleDeg * Math.PI) / 180;
    const heading = baseHeading + angleRad;
    const dirX = Math.sin(heading);
    const dirZ = Math.cos(heading);

    // Start from the sensor position on the ring, not robot center
    const startX = robotX + dirX * SENSOR_RING_RADIUS;
    const startZ = robotZ + dirZ * SENSOR_RING_RADIUS;

    let minDist = MAX_SENSOR_RANGE;
    if (obstacles.length > 0) {
      for (const obs of obstacles) {
        const dist = rayVsOrientedRect(startX, startZ, dirX, dirZ, obs);
        if (dist >= 0 && dist < minDist) {
          minDist = dist;
        }
      }
    }

    rays.push({
      startX,
      startY: sensorY,
      startZ,
      endX: startX + dirX * minDist,
      endY: sensorY,
      endZ: startZ + dirZ * minDist,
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
 * Ray vs oriented rectangle intersection (2D slab method).
 * Returns distance to hit, or -1 if no hit.
 */
function rayVsOrientedRect(
  originX: number,
  originZ: number,
  dirX: number,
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

  // Return closest positive intersection
  if (tMax < 0) return -1;
  return tMin >= 0 ? tMin : tMax;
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
