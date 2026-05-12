// ==========================================
// EduRoboSim — Main 3D Scene Component
// ==========================================

import { useRef, useEffect, useLayoutEffect, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Grid, Sky, Line } from "@react-three/drei";
import * as THREE from "three";
import type { LevelObject, CollisionObstacle, TriggerZone } from "../types";
import { ObjectType } from "../types";
import { useGameStore } from "../store/gameStore";
import { logger } from "../utils/logger";
import {
  levelObjectsToObstacles,
  levelObjectsToTriggers,
  resolveCollisions,
  computeSensorRays,
  getLineSensorValue,
  checkTriggerOverlap,
  clampDelta,
  computeRobotTilt,
} from "../core/collision";
import { SENSOR_ANGLE_OFFSETS_DEG } from "../core/sensorConfig";

// ==========================================
// Scene Objects
// ==========================================

function FloorObject({ obj }: { obj: LevelObject }) {
  return (
    <mesh position={[obj.position.x, obj.position.y, obj.position.z]}>
      <boxGeometry args={[obj.size.width, obj.size.height, obj.size.depth]} />
      <meshStandardMaterial color={obj.color ?? "#808080"} />
    </mesh>
  );
}

function WallObject({ obj }: { obj: LevelObject }) {
  return (
    <mesh
      position={[obj.position.x, obj.position.y + obj.size.height / 2, obj.position.z]}
      rotation={[obj.rotation.x, obj.rotation.y, obj.rotation.z]}
    >
      <boxGeometry args={[obj.size.width, obj.size.height, obj.size.depth]} />
      <meshStandardMaterial color={obj.color ?? "#2c3e50"} />
    </mesh>
  );
}

function RampObject({ obj }: { obj: LevelObject }) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(obj.size.width, 0);
  shape.lineTo(obj.size.width, obj.size.height);
  shape.closePath();

  const extrudeSettings = { depth: obj.size.depth, bevelEnabled: false };
  const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geometry.center();

  return (
    <mesh
      position={[obj.position.x, obj.position.y + obj.size.height / 2, obj.position.z]}
      rotation={[obj.rotation.x, obj.rotation.y, obj.rotation.z]}
      geometry={geometry}
    >
      <meshStandardMaterial color={obj.color ?? "#e67e22"} />
    </mesh>
  );
}

function TriggerObject({ obj }: { obj: LevelObject }) {
  const ref = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.rotation.y += delta * 0.5;
    }
  });

  return (
    <mesh
      ref={ref}
      position={[obj.position.x, obj.position.y + 0.025, obj.position.z]}
    >
      <cylinderGeometry args={[obj.size.width / 2, obj.size.width / 2, 0.05, 32]} />
      <meshStandardMaterial
        color={obj.color ?? "#27ae60"}
        transparent
        opacity={0.6}
      />
    </mesh>
  );
}

function BumpObject({ obj }: { obj: LevelObject }) {
  return (
    <mesh position={[obj.position.x, obj.position.y + obj.size.height / 2, obj.position.z]}>
      <boxGeometry args={[obj.size.width, obj.size.height, obj.size.depth]} />
      <meshStandardMaterial color={obj.color ?? "#95a5a6"} />
    </mesh>
  );
}

function LineObject({ obj }: { obj: LevelObject }) {
  // Render slightly above its specified Y position to avoid z-fighting
  return (
    <mesh 
      position={[obj.position.x, obj.position.y + 0.001, obj.position.z]}
      rotation={[obj.rotation.x, obj.rotation.y, obj.rotation.z]}
    >
      <boxGeometry args={[obj.size.width, 0.002, obj.size.depth]} />
      <meshStandardMaterial color={obj.color ?? "#000000"} />
    </mesh>
  );
}

function LevelObjectRenderer({ obj }: { obj: LevelObject }) {
  switch (obj.type) {
    case ObjectType.Floor:
      return <FloorObject obj={obj} />;
    case ObjectType.Wall:
      return <WallObject obj={obj} />;
    case ObjectType.Ramp:
      return <RampObject obj={obj} />;
    case ObjectType.Trigger:
      return <TriggerObject obj={obj} />;
    case ObjectType.Bump:
      return <BumpObject obj={obj} />;
    case ObjectType.Line:
      return <LineObject obj={obj} />;
    case ObjectType.Start:
      return null; // Start marker is implicit in robot position
    default:
      logger.warn("Scene3D", `Unknown object type: ${obj.type}`);
      return null;
  }
}

// ==========================================
// Collider Wireframe Debug View
// ==========================================

// Debug renderer for robot collision bounds — EXACT shape matching
export function RobotColliderDebug() {
  // ============================================
  // ALL HOOKS FIRST — Rules of Hooks compliance
  // ============================================
  const showColliders = useGameStore((s) => s.showColliders);
  const selectedRobot = useGameStore((s) => s.selectedRobot);
  const robotRotation = useGameStore((s) => s.robotRotation);
  const pitch = useGameStore((s) => s.robotPitch);
  const roll = useGameStore((s) => s.robotRoll);
  const position = useGameStore((s) => s.robotPosition);

  // Pre-create materials and geometries to ensure consistent hook order
  const material = useMemo(() => new THREE.LineBasicMaterial({ color: "#ff00ff" }), []);

  const squareGeometry = useMemo(
    () => new THREE.EdgesGeometry(new THREE.BoxGeometry(0.6, 0.382, 0.8)), // 0.38 + 2mm margin
    []
  );

  const cylinderGeom = useMemo(
    () => new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.35, 0.35, 0.202, 32)), // 0.2 + 2mm margin
    []
  );

  const hemisphereGeom = useMemo(
    () => new THREE.EdgesGeometry(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
    []
  );

  // Early return AFTER all hooks
  if (!showColliders) return null;

  if (selectedRobot === "square") {
    // Square robot: body box 0.6 x 0.3 x 0.8
    // Group origin at wheel center (y = pos.y = 0.13)
    // Collision center at y = 0.11 relative to group origin
    return (
      <primitive
        object={new THREE.LineSegments(squareGeometry, material)}
        position={[position.x, position.y + 0.11, position.z]}
        rotation={new THREE.Euler(pitch, robotRotation, roll, "YXZ")}
      />
    );
  } else {
    // Round robot: disc cylinder (r=0.35, h=0.2) + dome hemisphere (r=0.2, top half)
    // Collision center at y = 0.16 relative to group origin
    return (
      <group rotation={new THREE.Euler(pitch, robotRotation, roll, "YXZ")} position={[position.x, position.y, position.z]}>
        {/* Disc body + dome — collective center at 0.16 */}
        <primitive
          object={new THREE.LineSegments(cylinderGeom, material)}
          position={[0, 0.16, 0]}
        />
        {/* Dome visualization match */}
        <primitive
          object={new THREE.LineSegments(hemisphereGeom, material)}
          position={[0, 0.26, 0]}
        />
      </group>
    );
  }
}

function ColliderWireframe({ obj }: { obj: LevelObject }) {
  // Wireframe material — bright cyan, always visible
  const wireframeMaterial = useMemo(() => new THREE.LineBasicMaterial({ color: "#00ffff", linewidth: 2 }), []);

  // Build wireframe geometry based on object type and transform
  const wireframeGeometry = useMemo((): THREE.BufferGeometry | null => {
    const geometry = new THREE.BufferGeometry();
    let positions: number[];

    // All objects are axis-aligned boxes except Ramp (extruded shape)
    const w = obj.size.width;
    const h = obj.size.height;
    const d = obj.size.depth;

    switch (obj.type) {
      case ObjectType.Wall:
      case ObjectType.Bump:
      case ObjectType.Floor:
      case ObjectType.Trigger: {
        // Box wireframe (12 edges)
        const x = w / 2, y = h / 2, z = d / 2;
        positions = [
          // Bottom face
          -x, -y, -z,   x, -y, -z,
          x, -y, -z,   x, -y,  z,
          x, -y,  z,  -x, -y,  z,
          -x, -y,  z,  -x, -y, -z,
          // Top face
          -x,  y, -z,   x,  y, -z,
          x,  y, -z,   x,  y,  z,
          x,  y,  z,  -x,  y,  z,
          -x,  y,  z,  -x,  y, -z,
          // Vertical edges
          -x, -y, -z,  -x,  y, -z,
          x, -y, -z,   x,  y, -z,
          x, -y,  z,   x,  y,  z,
          -x, -y,  z,  -x,  y,  z,
        ];
        break;
      }

      case ObjectType.Ramp: {
        // Ramp shape: right triangle in XY (width w, height h), extruded by depth d.
        // Shape vertices before center(): (0,0), (w,0), (w,h). Extrude along Z.
        // After centering, the prism is centered at origin. Build its wireframe explicitly.
        // The triangular prism has 9 vertices: 3 on bottom, 3 on top.
        // We'll define vertices in local coords centered.
        // Original right triangle: A=(0,0), B=(w,0), C=(w,h). Extrude back by d => creates a triangular prism.
        // After center(), the center of mass is at (w/2, h/3, d/2) relative to origin? Actually ExtrudeGeometry center() centers the bounding box.
        // Bounding box dimensions: X: [0, w] => width w; Y: [0, h] => height h; Z: [0, d] => depth d.
        // After centering, offsets: X: -w/2..w/2, Y: -h/2..h/2, Z: -d/2..d/2.
        // The triangular prism vertices (local):
        // Bottom face triangle (Z = -d/2):
        //   V0: (-w/2, -h/2, -d/2)
        //   V1: ( w/2, -h/2, -d/2)
        //   V2: ( w/2,  h/2, -d/2)
        // Top face triangle (Z = d/2):
        //   V3: (-w/2, -h/2,  d/2)
        //   V4: ( w/2, -h/2,  d/2)
        //   V5: ( w/2,  h/2,  d/2)
        // Note: The triangle is right-angled at X=max? Actually after centering, the triangle's right angle is at (w/2, -h/2)?? Let's reconstruct.
        // Original triangle before centering: (0,0) bottom-left, (w,0) bottom-right, (w,h) top-right. That's a right triangle at bottom-right corner? Actually legs along +X and +Y from (w,0)? Points: A(0,0) left-bottom, B(w,0) right-bottom, C(w,h) right-top. Right angle at B(w,0) (since AB along +X, BC along +Y). After centering, subtract (w/2, h/3? No, center of bounding box is at (w/2, h/2). But ExtrudeGeometry.center() centers the bounding box (not centroid). Bounding box: minX=0, maxX=w, minY=0, maxY=h => center = (w/2, h/2). So subtract (w/2, h/2) from all vertices.
        // Subtract (w/2, h/2):
        // A: (0 - w/2, 0 - h/2) = (-w/2, -h/2)
        // B: (w - w/2, 0 - h/2) = ( w/2, -h/2)
        // C: (w - w/2, h - h/2) = ( w/2,  h/2)
        // Z: extrude from 0 to d, center Z at d/2. Subtract d/2: Z coordinates become -d/2..d/2.
        // So vertices:
        // Bottom: A(-w/2,-h/2,-d/2), B(w/2,-h/2,-d/2), C(w/2,h/2,-d/2)
        // Top: A'(-w/2,-h/2,d/2), B'(w/2,-h/2,d/2), C'(w/2,h/2,d/2)
        // That's a right triangular prism. The right angle at B/B'.
        // Edges: bottom triangle (A-B, B-C, C-A), top triangle (A'-B', B'-C', C'-A'), and vertical edges (A-A', B-B', C-C').
        const hw = w / 2;
        const hh = h / 2;
        const hd = d / 2;
        const v0 = [-hw, -hh, -hd];
        const v1 = [ hw, -hh, -hd];
        const v2 = [ hw,  hh, -hd];
        const v3 = [-hw, -hh,  hd];
        const v4 = [ hw, -hh,  hd];
        const v5 = [ hw,  hh,  hd];
        positions = [
          // bottom triangle edges
          ...v0, ...v1,
          ...v1, ...v2,
          ...v2, ...v0,
          // top triangle edges
          ...v3, ...v4,
          ...v4, ...v5,
          ...v5, ...v3,
          // vertical edges
          ...v0, ...v3,
          ...v1, ...v4,
          ...v2, ...v5,
        ];
        break;
      }

      case ObjectType.Start:
        return null;

      default:
        return null;
    }

    const vertices = new Float32Array(positions);
    geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    return geometry;
  }, [obj.type, obj.size]);

  if (!wireframeGeometry) return null;

  // Transform: Y offset matches the collider's center calculation
  const centerY = obj.type === ObjectType.Floor ? obj.position.y : obj.position.y + obj.size.height / 2;
  const position = useMemo(() => [
    obj.position.x,
    centerY,
    obj.position.z
  ] as [number, number, number], [obj.position.x, centerY, obj.position.z]);

  const rotation = useMemo(() => [
    obj.rotation.x,
    obj.rotation.y,
    obj.rotation.z
  ] as [number, number, number], [obj.rotation.x, obj.rotation.y, obj.rotation.z]);

  return (
    <primitive object={new THREE.LineSegments(wireframeGeometry, wireframeMaterial)} position={position} rotation={rotation} />
  );
}

// ==========================================
// Robot — shared physics hook
// ==========================================

const WHEEL_RADIUS = 0.08; // meters — gives circumference ≈ 0.503m, 2 rotations ≈ 1m
const WHEEL_CIRCUMFERENCE = 2 * Math.PI * WHEEL_RADIUS;
const VELOCITY_SCALE = 3; // motor speed (0-1) → m/s (0-3)

function useRobotPhysics(sensorYOffset: number) {
  const groupRef = useRef<THREE.Group>(null);
  const currentLevel = useGameStore((s) => s.currentLevel);
  const initialState = useGameStore.getState();
  const lastResetTime = useGameStore((s) => s.lastResetTime);
  const positionRef = useRef(new THREE.Vector3(initialState.robotPosition.x, initialState.robotPosition.y, initialState.robotPosition.z));
  const rotationRef = useRef(initialState.robotRotation);
  const pitchRef = useRef(0);
  const rollRef = useRef(0);
  const leftEncoderRef = useRef(0);
  const rightEncoderRef = useRef(0);
  const obstaclesRef = useRef<CollisionObstacle[]>([]);
  const triggersRef = useRef<TriggerZone[]>([]);
  const lastTrailPosRef = useRef<THREE.Vector3>(new THREE.Vector3(initialState.robotPosition.x, initialState.robotPosition.y, initialState.robotPosition.z));
  const stationaryStartTimeRef = useRef<number | null>(null);
  const lastPhysicalPosRef = useRef<THREE.Vector3>(new THREE.Vector3(initialState.robotPosition.x, initialState.robotPosition.y, initialState.robotPosition.z));
  const lastPhysicalRotationRef = useRef<number>(initialState.robotRotation);

  // Pre-compute collision data when level changes
  useEffect(() => {
    if (currentLevel) {
      obstaclesRef.current = levelObjectsToObstacles(currentLevel.objects);
      triggersRef.current = levelObjectsToTriggers(currentLevel.objects);
      logger.info("Robot", `Collision data: ${obstaclesRef.current.length} obstacles, ${triggersRef.current.length} triggers`);
    } else {
      obstaclesRef.current = [];
      triggersRef.current = [];
    }
  }, [currentLevel]);

  useFrame((_, rawDelta) => {
    if (!groupRef.current) return;

    // Read directly from store to avoid stale closure in useFrame
    const state = useGameStore.getState();
    // Continue physics and trigger checks even if script finished (!isRunning),
    // because we need 2 seconds of stationary time AFTER the script stops.
    // We only skip if the level is ALREADY completed or if some other blocking state is active.
    if (state.isCompleted) return;

    const leftSpeed = state.motorSpeeds.left;
    const rightSpeed = state.motorSpeeds.right;

    // Clamp delta to prevent tunneling
    const delta = clampDelta(rawDelta);

    // Differential drive kinematics
    // Robot faces -Z (sensor at z=-0.45), so forward motion is -Z when rotation=0
    const linearVel = (leftSpeed + rightSpeed) / 2 * VELOCITY_SCALE; // m/s
    const angularVel = (rightSpeed - leftSpeed) / 0.5 * 2; // wheel base 0.5m

    rotationRef.current += angularVel * delta;

    // Desired position from kinematics (forward = -Z when rotation=0)
    const heading = rotationRef.current + Math.PI; // flip so positive speed → -Z
    const desiredX = positionRef.current.x + Math.sin(heading) * linearVel * delta;
    const desiredZ = positionRef.current.z + Math.cos(heading) * linearVel * delta;

    const selectedRobot = useGameStore.getState().selectedRobot;
    // Square: body top 0.30, wheel bottom -0.08 => height 0.38 => half 0.19, center 0.11
    // Round: dome top 0.40, wheel bottom -0.08 => height 0.48 => half 0.24, center 0.16
    // Added 1mm margin to halfHeight to prevent sinking
    const bodyCenterOffset = selectedRobot === "square" ? 0.11 : 0.16;
    const robotHalfHeight = selectedRobot === "square" ? 0.191 : 0.241;
    const desiredY = positionRef.current.y + bodyCenterOffset;

    // Resolve collisions with level obstacles
    const collisionResult = resolveCollisions(
      desiredX,
      desiredY,
      desiredZ,
      robotHalfHeight,
      rotationRef.current,
      obstaclesRef.current
    );

    // Apply corrected position
    positionRef.current.x = collisionResult.x;
    positionRef.current.y = collisionResult.y - bodyCenterOffset;
    positionRef.current.z = collisionResult.z;

    const baseHeight = collisionResult.y - robotHalfHeight;
    const tilt = computeRobotTilt(
      collisionResult.x,
      collisionResult.z,
      rotationRef.current,
      baseHeight,
      obstaclesRef.current
    );

    // Smooth the visual tilt interpolation (0.2 alpha)
    pitchRef.current = THREE.MathUtils.lerp(pitchRef.current, tilt.pitch, 0.2);
    rollRef.current = THREE.MathUtils.lerp(rollRef.current, tilt.roll, 0.2);

    groupRef.current.position.copy(positionRef.current);
    groupRef.current.rotation.set(pitchRef.current, rotationRef.current, rollRef.current, "YXZ");

    // Update per-motor encoders (1 unit = 1 full wheel rotation, signed)
    leftEncoderRef.current += leftSpeed * VELOCITY_SCALE * delta / WHEEL_CIRCUMFERENCE;
    rightEncoderRef.current += rightSpeed * VELOCITY_SCALE * delta / WHEEL_CIRCUMFERENCE;

    // Compute Y position for sensor ring
    const robotY = positionRef.current.y + sensorYOffset;
    const sensorY = robotY;

    // Compute all 8 sensor rays (single source of truth for physics + visualization)
    const sensorRays = computeSensorRays(
      collisionResult.x,
      collisionResult.z,
      rotationRef.current,
      obstaclesRef.current,
      sensorY,
      pitchRef.current,
      rollRef.current
    );

    useGameStore.getState().updateSensorData({
      distance: sensorRays[0].distance,        // backward compat
      sensorDistances: sensorRays.map((r) => r.distance),
      sensorRays: sensorRays,
      leftEncoder: leftEncoderRef.current,
      rightEncoder: rightEncoderRef.current,
      encoder: (leftEncoderRef.current + rightEncoderRef.current) / 2,
      gyro: -(rotationRef.current * 180) / Math.PI,
      lineLeft: getLineSensorValue(collisionResult.x, collisionResult.z, rotationRef.current, obstaclesRef.current, -0.2, -0.4),
      lineRight: getLineSensorValue(collisionResult.x, collisionResult.z, rotationRef.current, obstaclesRef.current, 0.2, -0.4),
    });

    useGameStore.getState().updateRobotPosition({
      x: positionRef.current.x,
      y: positionRef.current.y,
      z: positionRef.current.z,
    });
    useGameStore.getState().updateRobotRotation(rotationRef.current);
    useGameStore.getState().updateRobotTilt(pitchRef.current, rollRef.current);

    // Trail logic: log position every 2cm
    if (positionRef.current.distanceTo(lastTrailPosRef.current) > 0.02) {
      useGameStore.getState().addTrailPoint({
        x: positionRef.current.x,
        y: positionRef.current.y,
        z: positionRef.current.z
      });
      lastTrailPosRef.current.copy(positionRef.current);
    }

    // Check trigger overlaps (win conditions)
    const activeTriggerId = checkTriggerOverlap(
      collisionResult.x,
      collisionResult.z,
      triggersRef.current
    );
    
    // Find the actual trigger object to check its required stationary time
    const activeTrigger = activeTriggerId ? triggersRef.current.find(t => t.id === activeTriggerId) : null;
    const requiredTime = activeTrigger?.requiredStationaryTime ?? 2.0; // Default to 2s for backward compat
    
    // Physical stationary check: did we actually move in the last frame?
    const distMoved = positionRef.current.distanceTo(lastPhysicalPosRef.current);
    const rotMoved = Math.abs(rotationRef.current - lastPhysicalRotationRef.current);
    
    // 1mm displacement or 0.1 degree rotation threshold for "stopped"
    const isPhysicallyStopped = distMoved < 0.001 && rotMoved < 0.001;
    // But we only clear the timer if we moved significantly (hysteresis to prevent jitter)
    const movedSignificantly = distMoved > 0.005 || rotMoved > 0.01;

    if (activeTrigger) {
      // If required time is 0, finish instantly on touch (even in motion)
      if (requiredTime <= 0) {
        const state = useGameStore.getState();
        if (!state.isCompleted) {
          logger.info("Robot", `Trigger activated instant: ${activeTrigger.id}`);
          state.completeLevel();
        }
      } 
      // Otherwise, require robot to stop for the specified time
      else if (isPhysicallyStopped) {
        if (stationaryStartTimeRef.current === null) {
          stationaryStartTimeRef.current = Date.now();
          useGameStore.getState().appendConsoleOutput(`Финишируем... не двигайтесь ${requiredTime.toFixed(1)} сек.`);
        } else {
          const elapsed = (Date.now() - stationaryStartTimeRef.current) / 1000;
          if (elapsed >= requiredTime) {
            const state = useGameStore.getState();
            if (!state.isCompleted) {
              logger.info("Robot", `Trigger activated stationary: ${activeTrigger.id}`);
              state.completeLevel();
              stationaryStartTimeRef.current = null;
            }
          }
        }
      } else if (movedSignificantly) {
        stationaryStartTimeRef.current = null;
      }
    } else {
      stationaryStartTimeRef.current = null;
    }
    
    // Update physical tracking refs for next frame
    lastPhysicalPosRef.current.copy(positionRef.current);
    lastPhysicalRotationRef.current = rotationRef.current;
  });

  // Reset on level change only (not on every position update)
  useLayoutEffect(() => {
    if (currentLevel) {
      positionRef.current.set(currentLevel.robot.position.x, currentLevel.robot.position.y, currentLevel.robot.position.z);
      rotationRef.current = currentLevel.robot.rotation;
      pitchRef.current = 0;
      rollRef.current = 0;
      leftEncoderRef.current = 0;
      rightEncoderRef.current = 0;
      lastTrailPosRef.current.set(currentLevel.robot.position.x, currentLevel.robot.position.y, currentLevel.robot.position.z);
      lastPhysicalPosRef.current.set(currentLevel.robot.position.x, currentLevel.robot.position.y, currentLevel.robot.position.z);
      lastPhysicalRotationRef.current = currentLevel.robot.rotation;
      stationaryStartTimeRef.current = null;
    }
  }, [currentLevel, lastResetTime]);

  return { groupRef, positionRef, rotationRef };
}

// ==========================================
// Sensor Ring — 8 distance sensor modules on a circle
// ==========================================

// Sensor components are in WORLD space (not children of robot group) so that
// they use the same coordinate convention as collision.ts.

function WorldSensorRing() {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    const state = useGameStore.getState();
    const rays = state.sensorData.sensorRays;
    const pitch = state.robotPitch;
    const yaw = state.robotRotation;
    const roll = state.robotRoll;

    groupRef.current.children.forEach((child, i) => {
      if (!rays || !rays[i]) return;
      child.position.set(rays[i].startX, rays[i].startY, rays[i].startZ);
      // Optional: align visually with rotation
      child.rotation.set(pitch, yaw, roll, "YXZ");
    });
  });

  return (
    <group ref={groupRef}>
      {SENSOR_ANGLE_OFFSETS_DEG.map((_, i) => (
        <mesh key={i}>
          <cylinderGeometry args={[0.025, 0.025, 0.02, 8]} />
          <meshStandardMaterial color="#e74c3c" />
        </mesh>
      ))}
    </group>
  );
}

// ==========================================
// Sensor Rays — visual raycast lines
// ==========================================

function WorldSensorRays() {
  const showSensorRays = useGameStore((s) => s.showSensorRays);
  const sensorRays = useGameStore((s) => s.sensorData.sensorRays);

  // Create 8 line objects once
  const lineData = useMemo(() => {
    const data: { geometry: THREE.BufferGeometry; material: THREE.LineBasicMaterial }[] = [];
    for (let i = 0; i < SENSOR_ANGLE_OFFSETS_DEG.length; i++) {
      const positions = new Float32Array([0, 0, 0, 0, 0, 1]); // placeholder
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const material = new THREE.LineBasicMaterial({ color: "#00ff00" });
      data.push({ geometry, material });
    }
    return data;
  }, []);

  useFrame(() => {
    if (!showSensorRays) return;

    // Guard: ensure we have 8 rays
    if (!sensorRays || sensorRays.length !== 8) return;

    for (let i = 0; i < lineData.length; i++) {
      const d = lineData[i];
      const ray = sensorRays[i];

      const attr = d.geometry.attributes.position as THREE.BufferAttribute;
      attr.setXYZ(0, ray.startX, ray.startY, ray.startZ);
      attr.setXYZ(1, ray.endX, ray.endY, ray.endZ);
      attr.needsUpdate = true;

      // Color based on distance
      if (ray.distance < 1.0) {
        d.material.color.set("#ff4444");
      } else if (ray.distance < 2.0) {
        d.material.color.set("#ffcc00");
      } else {
        d.material.color.set("#00ff00");
      }
    }
  });

  if (!showSensorRays) return null;

  return (
    <group>
      {lineData.map((d, i) => (
        <primitive key={i} object={new THREE.Line(d.geometry, d.material)} />
      ))}
    </group>
  );
}

// ==========================================
// Trail Renderer (Odometry visual)
// ==========================================

function WorldTrailRenderer() {
  const points = useGameStore((s) => s.robotTrail);

  // Convert Vec3[] to THREE.Vector3 array
  const linePoints = useMemo(() => {
    // Lift the trail slightly above ground (y+0.01) to prevent z-fighting
    return points.map((p) => new THREE.Vector3(p.x, p.y + 0.01, p.z));
  }, [points]);

  // We only draw if we have at least 2 points
  if (!points || points.length < 2) return null;

  return (
    <Line
      points={linePoints}
      color="#2ecc71"
      lineWidth={3}
      transparent={true}
      opacity={0.8}
    />
  );
}

// ==========================================
// Square Robot (4 wheels)
// ==========================================

function SquareRobot() {
  const WHEEL_Y = 0.0;
  const BODY_Y = 0.15;
  const SENSOR_Y_OFFSET = BODY_Y + 0.15; // 0.30 m above robot group origin
  const { groupRef, positionRef } = useRobotPhysics(SENSOR_Y_OFFSET);
  const pos = positionRef.current;

  // Sensor height in world coordinates:
  // robot group y = pos.y (usually 0.13 from ground)
  // sensor Y = pos.y + SENSOR_Y_OFFSET = 0.13 + 0.30 = 0.43
  // Measured from floor to center of sensor cube (height 0.08) → top at 0.47

  return (
    <>
      <group ref={groupRef} position={[pos.x, pos.y, pos.z]}>
        {/* Body */}
        <mesh position={[0, BODY_Y, 0]}>
          <boxGeometry args={[0.6, 0.3, 0.8]} />
          <meshStandardMaterial color="#f1c40f" />
        </mesh>
        {/* Wheels - Left */}
        <mesh position={[-0.35, WHEEL_Y, 0.25]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.08, 32]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        <mesh position={[-0.35, WHEEL_Y, -0.25]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.08, 32]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        {/* Wheels - Right */}
        <mesh position={[0.35, WHEEL_Y, 0.25]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.08, 32]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        <mesh position={[0.35, WHEEL_Y, -0.25]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.08, 32]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        {/* Sensor (distance sensor) — on top of body front */}
        <mesh position={[0, BODY_Y + 0.15, -0.45]}>
          <boxGeometry args={[0.15, 0.08, 0.1]} />
          <meshStandardMaterial color="#e74c3c" />
        </mesh>
        {/* Direction indicator */}
        <mesh position={[0, BODY_Y + 0.12, -0.5]}>
          <coneGeometry args={[0.05, 0.1, 8]} />
          <meshStandardMaterial color="#e74c3c" />
        </mesh>
        {/* Line sensors (visual) — on the "hood" */}
        <mesh position={[-0.2, BODY_Y + 0.01, -0.4]}>
          <cylinderGeometry args={[0.03, 0.03, 0.02, 16]} />
          <meshStandardMaterial color="#2c3e50" />
        </mesh>
        <mesh position={[0.2, BODY_Y + 0.01, -0.4]}>
          <cylinderGeometry args={[0.03, 0.03, 0.02, 16]} />
          <meshStandardMaterial color="#2c3e50" />
        </mesh>
      </group>
      {/* World-space sensors use physics-computed coordinates.
          Sensor ring Y = pos.y + SENSOR_Y_OFFSET matches sensor cube center. */}
      <WorldSensorRing />
      <WorldSensorRays />
      <WorldTrailRenderer />
      <RobotColliderDebug />
    </>
  );
}

// ==========================================
// Round Robot (2 wheels, circular body)
// ==========================================

function RoundRobot() {
  const WHEEL_Y = 0.0;
  const CASTOR_Y = -0.02;
  const DISC_Y = 0.10;
  const DOME_Y = 0.20;
  const SENSOR_Y_OFFSET = DISC_Y + 0.1; // 0.20 m above robot group origin
  const { groupRef, positionRef } = useRobotPhysics(SENSOR_Y_OFFSET);
  const pos = positionRef.current;

  // Sensor height in world:
  // robot group y = pos.y (typically 0.13)
  // sensor Y = pos.y + 0.20 = 0.33 above ground
  // Sensor cube center matches this.

  return (
    <>
      <group ref={groupRef} position={[pos.x, pos.y, pos.z]}>
        {/* Body — circular disc */}
        <mesh position={[0, DISC_Y, 0]}>
          <cylinderGeometry args={[0.35, 0.35, 0.2, 32]} />
          <meshStandardMaterial color="#3498db" />
        </mesh>
        {/* Top dome */}
        <mesh position={[0, DOME_Y, 0]}>
          <sphereGeometry args={[0.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#2980b9" />
        </mesh>
        {/* Wheel - Left */}
        <mesh position={[-0.3, WHEEL_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.06, 32]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        {/* Wheel - Right */}
        <mesh position={[0.3, WHEEL_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.06, 32]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        {/* Castor ball (back support) */}
        <mesh position={[0, CASTOR_Y, 0.25]}>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshStandardMaterial color="#666666" />
        </mesh>
        {/* Sensor (ultrasonic) — front of disc */}
        <mesh position={[0, DISC_Y + 0.1, -0.35]}>
          <boxGeometry args={[0.12, 0.06, 0.08]} />
          <meshStandardMaterial color="#e74c3c" />
        </mesh>
        {/* Direction indicator */}
        <mesh position={[0, DISC_Y + 0.08, -0.38]}>
          <coneGeometry args={[0.04, 0.08, 8]} />
          <meshStandardMaterial color="#e74c3c" />
        </mesh>
        {/* Line sensors (visual) — on the "hood" */}
        <mesh position={[-0.18, DISC_Y + 0.105, -0.3]}>
          <cylinderGeometry args={[0.02, 0.02, 0.01, 16]} />
          <meshStandardMaterial color="#2c3e50" />
        </mesh>
        <mesh position={[0.18, DISC_Y + 0.105, -0.3]}>
          <cylinderGeometry args={[0.02, 0.02, 0.01, 16]} />
          <meshStandardMaterial color="#2c3e50" />
        </mesh>
      </group>
      {/* World-space sensors use physics-computed coordinates. */}
      <WorldSensorRing />
      <WorldSensorRays />
      <WorldTrailRenderer />
      <RobotColliderDebug />
    </>
  );
}

// ==========================================
// Robot — selects variant based on store
// ==========================================

function Robot() {
  const selectedRobot = useGameStore((s) => s.selectedRobot);
  return selectedRobot === "round" ? <RoundRobot /> : <SquareRobot />;
}

// ==========================================
// Lighting & Environment
// ==========================================

function SceneLighting() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight
        position={[10, 15, 10]}
        intensity={1.2}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />
      <pointLight position={[-5, 5, -5]} intensity={0.3} />
    </>
  );
}

function SceneEnvironment() {
  return (
    <>
      <Grid
        args={[50, 50]}
        position={[0, 0.051, 0]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#444444"
        sectionSize={5}
        sectionThickness={1}
        sectionColor="#666666"
        fadeDistance={30}
        fadeStrength={1}
        followCamera={false}
        infiniteGrid
      />
      <Sky sunPosition={[100, 50, 100]} />
    </>
  );
}

// ==========================================
// Camera Controller
// ==========================================

function CameraController() {
  const { camera } = useThree();

  useEffect(() => {
    camera.position.set(5, 8, 10);
    camera.lookAt(0, 0, 0);
  }, [camera]);

  return (
    <OrbitControls
      enablePan
      enableZoom
      enableRotate
      maxPolarAngle={Math.PI / 2.1}
      minDistance={2}
      maxDistance={50}
    />
  );
}

// ==========================================
// Main Scene Component
// ==========================================

export function Scene3D() {
  const { currentLevel, showColliders } = useGameStore();

  return (
    <div style={{ width: "100%", height: "100%", background: "#1a1a2e" }}>
      <Canvas
        camera={{ fov: 60, near: 0.1, far: 1000 }}
        shadows
        gl={{ antialias: true }}
      >
        <SceneLighting />
        <SceneEnvironment />
        <CameraController />

        {currentLevel?.objects.map((obj) => (
          <LevelObjectRenderer key={obj.id} obj={obj} />
        ))}

        {showColliders && (
          <group>
            {currentLevel?.objects.map((obj) => (
              <ColliderWireframe key={obj.id} obj={obj} />
            ))}
          </group>
        )}

        <Robot />
      </Canvas>
    </div>
  );
}
