// ==========================================
// EduRoboSim — Main 3D Scene Component
// ==========================================

import { useRef, useEffect, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Grid, Sky } from "@react-three/drei";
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
  checkTriggerOverlap,
  clampDelta,
} from "../core/collision";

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
      position={[obj.position.x, obj.position.y + 0.01, obj.position.z]}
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
    case ObjectType.Start:
      return null; // Start marker is implicit in robot position
    default:
      logger.warn("Scene3D", `Unknown object type: ${obj.type}`);
      return null;
  }
}

// ==========================================
// Robot — shared physics hook
// ==========================================

const WHEEL_RADIUS = 0.08; // meters — gives circumference ≈ 0.503m, 2 rotations ≈ 1m
const WHEEL_CIRCUMFERENCE = 2 * Math.PI * WHEEL_RADIUS;
const VELOCITY_SCALE = 3; // motor speed (0-1) → m/s (0-3)

function useRobotPhysics() {
  const groupRef = useRef<THREE.Group>(null);
  const currentLevel = useGameStore((s) => s.currentLevel);
  const initialState = useGameStore.getState();
  const positionRef = useRef(new THREE.Vector3(initialState.robotPosition.x, initialState.robotPosition.y, initialState.robotPosition.z));
  const rotationRef = useRef(initialState.robotRotation);
  const leftEncoderRef = useRef(0);
  const rightEncoderRef = useRef(0);
  const obstaclesRef = useRef<CollisionObstacle[]>([]);
  const triggersRef = useRef<TriggerZone[]>([]);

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
    if (!state.isRunning && !state.manualControl) return;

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

    // Resolve collisions with level obstacles
    const collisionResult = resolveCollisions(
      desiredX,
      desiredZ,
      rotationRef.current,
      obstaclesRef.current
    );

    // Apply corrected position
    positionRef.current.x = collisionResult.x;
    positionRef.current.z = collisionResult.z;

    groupRef.current.position.copy(positionRef.current);
    groupRef.current.rotation.y = rotationRef.current;

    // Update per-motor encoders (1 unit = 1 full wheel rotation, signed)
    leftEncoderRef.current += leftSpeed * VELOCITY_SCALE * delta / WHEEL_CIRCUMFERENCE;
    rightEncoderRef.current += rightSpeed * VELOCITY_SCALE * delta / WHEEL_CIRCUMFERENCE;

    // Compute all 8 sensor rays (single source of truth for physics + visualization)
    const sensorRays = computeSensorRays(
      collisionResult.x,
      collisionResult.z,
      rotationRef.current,
      obstaclesRef.current
    );

    useGameStore.getState().updateSensorData({
      distance: sensorRays[0].distance,        // backward compat
      sensorDistances: sensorRays.map((r) => r.distance),
      sensorRays: sensorRays.map((r) => ({ startX: r.startX, startZ: r.startZ, endX: r.endX, endZ: r.endZ })),
      leftEncoder: leftEncoderRef.current,
      rightEncoder: rightEncoderRef.current,
      encoder: (leftEncoderRef.current + rightEncoderRef.current) / 2,
      gyro: (rotationRef.current * 180) / Math.PI,
    });

    useGameStore.getState().updateRobotPosition({
      x: positionRef.current.x,
      y: positionRef.current.y,
      z: positionRef.current.z,
    });
    useGameStore.getState().updateRobotRotation(rotationRef.current);

    // Check trigger overlaps (win conditions)
    const triggerId = checkTriggerOverlap(
      collisionResult.x,
      collisionResult.z,
      triggersRef.current
    );
    if (triggerId) {
      const state = useGameStore.getState();
      if (!state.isCompleted) {
        logger.info("Robot", `Trigger activated: ${triggerId}`);
        state.completeLevel();
      }
    }
  });

  // Reset on level change only (not on every position update)
  useEffect(() => {
    if (currentLevel) {
      positionRef.current.set(currentLevel.robot.position.x, currentLevel.robot.position.y, currentLevel.robot.position.z);
      rotationRef.current = currentLevel.robot.rotation;
      leftEncoderRef.current = 0;
      rightEncoderRef.current = 0;
    }
  }, [currentLevel]);

  return { groupRef, positionRef, rotationRef };
}

// ==========================================
// Sensor Ring — 8 ultrasonic modules on a circle
// ==========================================

const SENSOR_RING_RADIUS = 0.28;
const SENSOR_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

// Sensor components are in WORLD space (not children of robot group) so that
// they use the same coordinate convention as collision.ts (CW angles via sin/cos).

function WorldSensorRing({ yOffset }: { yOffset: number }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    const state = useGameStore.getState();
    const pos = state.robotPosition;
    const rotation = state.robotRotation;
    const baseHeading = rotation + Math.PI; // same as collision.ts

    groupRef.current.children.forEach((child, i) => {
      const angleRad = (SENSOR_ANGLES[i] * Math.PI) / 180;
      const heading = baseHeading + angleRad;
      child.position.set(
        pos.x + Math.sin(heading) * SENSOR_RING_RADIUS,
        yOffset,
        pos.z + Math.cos(heading) * SENSOR_RING_RADIUS
      );
    });
  });

  return (
    <group ref={groupRef}>
      {SENSOR_ANGLES.map((_, i) => (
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

function WorldSensorRays({ yOffset }: { yOffset: number }) {
  const showSensorRays = useGameStore((s) => s.showSensorRays);

  // Create 8 line objects once
  const lineData = useMemo(() => {
    const data: { geometry: THREE.BufferGeometry; material: THREE.LineBasicMaterial }[] = [];
    for (let i = 0; i < SENSOR_ANGLES.length; i++) {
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

    const state = useGameStore.getState();
    const sensorDistances = state.sensorData.sensorDistances;
    const pos = state.robotPosition;
    const rotation = state.robotRotation;
    const baseHeading = rotation + Math.PI; // same as collision.ts

    // Always provide 8 valid distances, default to max range
    const defaultDist = 4.0;
    const distances = Array.isArray(sensorDistances) && sensorDistances.length === 8
      ? sensorDistances
      : Array(8).fill(defaultDist);

    for (let i = 0; i < lineData.length; i++) {
      const d = lineData[i];
      const dist = distances[i];

      // Start from sensor position on the ring (not robot center)
      const angleRad = (SENSOR_ANGLES[i] * Math.PI) / 180;
      const heading = baseHeading + angleRad;
      const startX = pos.x + Math.sin(heading) * SENSOR_RING_RADIUS;
      const startZ = pos.z + Math.cos(heading) * SENSOR_RING_RADIUS;
      const endX = pos.x + Math.sin(heading) * (SENSOR_RING_RADIUS + dist);
      const endZ = pos.z + Math.cos(heading) * (SENSOR_RING_RADIUS + dist);

      const attr = d.geometry.attributes.position as THREE.BufferAttribute;
      attr.setXYZ(0, startX, yOffset, startZ);
      attr.setXYZ(1, endX, yOffset, endZ);
      attr.needsUpdate = true;

      // Color based on distance
      if (dist < 1.0) {
        d.material.color.set("#ff4444");
      } else if (dist < 2.0) {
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
// Square Robot (4 wheels)
// ==========================================

function SquareRobot() {
  const { groupRef, positionRef } = useRobotPhysics();
  const pos = positionRef.current;

  // Wheel radius = 0.08 → wheel center at floorTop(0.05) + 0.08 = 0.13
  // Group y = 0.13 → wheel mesh y = 0 (0.13 + 0 = 0.13)
  // Body overlaps top half of wheels: body bottom at wheel center (0.13)
  // Body height=0.3 → body center at 0.13 + 0.15 = 0.28
  // Group y = 0.13 → body mesh y = 0.15
  const WHEEL_Y = 0.0;
  const BODY_Y = 0.15;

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
          <cylinderGeometry args={[0.08, 0.08, 0.08, 16]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        <mesh position={[-0.35, WHEEL_Y, -0.25]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.08, 16]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        {/* Wheels - Right */}
        <mesh position={[0.35, WHEEL_Y, 0.25]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.08, 16]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        <mesh position={[0.35, WHEEL_Y, -0.25]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.08, 16]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        {/* Sensor (ultrasonic) — on top of body front */}
        <mesh position={[0, BODY_Y + 0.15, -0.45]}>
          <boxGeometry args={[0.15, 0.08, 0.1]} />
          <meshStandardMaterial color="#e74c3c" />
        </mesh>
        {/* Direction indicator */}
        <mesh position={[0, BODY_Y + 0.12, -0.5]}>
          <coneGeometry args={[0.05, 0.1, 8]} />
          <meshStandardMaterial color="#e74c3c" />
        </mesh>
      </group>
      {/* World-space sensors use collision.ts formula directly.
          Body center in world: pos.y + BODY_Y = 0.17 + 0.15 = 0.32.
          Body top in world: 0.32 + 0.15 (half-height) = 0.47.
          Sensor cube height = 0.02, center just above body top. */}
      <WorldSensorRing yOffset={pos.y + BODY_Y + 0.16} />
      <WorldSensorRays yOffset={pos.y + BODY_Y + 0.16} />
    </>
  );
}

// ==========================================
// Round Robot (2 wheels, circular body)
// ==========================================

function RoundRobot() {
  const { groupRef, positionRef } = useRobotPhysics();
  const pos = positionRef.current;

  // Wheel radius = 0.08 → wheel center at floorTop(0.05) + 0.08 = 0.13
  // Group y = 0.13 → wheel mesh y = 0
  // Castor ball radius = 0.06 → center at 0.05 + 0.06 = 0.11 → mesh y = -0.02
  // Disc overlaps top half of wheels: disc bottom at wheel center (0.13)
  // Disc half-height = 0.1 → center at 0.23 → mesh y = 0.23 - 0.13 = 0.10
  // Dome sits on disc top (0.33) → mesh y = 0.33 - 0.13 = 0.20
  const WHEEL_Y = 0.0;
  const CASTOR_Y = -0.02;
  const DISC_Y = 0.10;
  const DOME_Y = 0.20;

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
          <cylinderGeometry args={[0.08, 0.08, 0.06, 16]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
        {/* Wheel - Right */}
        <mesh position={[0.3, WHEEL_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.08, 0.06, 16]} />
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
      </group>
      {/* World-space sensors use collision.ts formula directly.
          Disc center in world: pos.y + DISC_Y = 0.17 + 0.08 = 0.25.
          Disc top in world: 0.25 + 0.1 (half-height) = 0.35.
          Sensor cube height = 0.02, center just above disc top. */}
      <WorldSensorRing yOffset={pos.y + DISC_Y + 0.11} />
      <WorldSensorRays yOffset={pos.y + DISC_Y + 0.11} />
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
  const { currentLevel } = useGameStore();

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

        <Robot />
      </Canvas>
    </div>
  );
}
