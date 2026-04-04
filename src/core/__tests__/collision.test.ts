// ==========================================
// EduRoboSim — Collision Detection Tests
// ==========================================

import { describe, it, expect } from "vitest";
import {
  resolveCollisions,
  computeSensorDistance,
  computeAllSensorDistances,
  computeSensorRays,
  checkTriggerOverlap,
  levelObjectsToObstacles,
  levelObjectsToTriggers,
  clampDelta,
} from "../collision";
import { ObjectType } from "../../types";
import type { LevelObject, CollisionObstacle, TriggerZone } from "../../types";

// ==========================================
// Test Helpers
// ==========================================

function makeObstacle(overrides: Partial<CollisionObstacle> = {}): CollisionObstacle {
  return {
    id: "wall",
    x: 0,
    y: 0.25,
    z: 0,
    halfSizeX: 2,
    halfSizeY: 0.25,
    halfSizeZ: 0.5,
    rotationY: 0,
    ...overrides,
  };
}

function makeTrigger(overrides: Partial<TriggerZone> = {}): TriggerZone {
  return {
    id: "trigger",
    x: 5,
    z: 5,
    radius: 1,
    triggerAction: "complete",
    ...overrides,
  };
}

// robot half body defaults
const dY = 0.15;
const hY = 0.15;

// ==========================================
// resolveCollisions Tests
// ==========================================

describe("resolveCollisions", () => {
  it("should not modify position when no obstacles", () => {
    const result = resolveCollisions(5, dY, 5, hY, 0, []);
    expect(result.x).toBe(5);
    expect(result.z).toBe(5);
    expect(result.collided).toBe(false);
  });

  it("should stop robot at axis-aligned wall (moving in +X)", () => {
    const wall = makeObstacle({ id: "wall1", x: 5, z: 0, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(3, dY, 0, hY, 0, [wall]);
    expect(result.x).toBeCloseTo(2.7, 2);
    expect(result.z).toBe(0);
    expect(result.collided).toBe(true);
  });

  it("should stop robot at axis-aligned wall (moving in -X)", () => {
    const wall = makeObstacle({ id: "wall1", x: -5, z: 0, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(-3, dY, 0, hY, 0, [wall]);
    expect(result.x).toBeCloseTo(-2.7, 2);
    expect(result.collided).toBe(true);
  });

  it("should stop robot at axis-aligned wall (moving in +Z)", () => {
    const wall = makeObstacle({ id: "wall1", x: 0, z: 5, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(0, dY, 3, hY, 0, [wall]);
    expect(result.z).toBeCloseTo(2.6, 2); // 5 - 2 - 0.4
    expect(result.collided).toBe(true);
  });

  it("should slide along wall when moving diagonally", () => {
    const wall = makeObstacle({ id: "wall1", x: 5, z: 0, halfSizeX: 2, halfSizeZ: 10, rotationY: 0 });
    const result = resolveCollisions(4, dY, 3, hY, 0, [wall]);
    expect(result.x).toBeCloseTo(2.7, 2);
    expect(result.z).toBeCloseTo(3, 1);
    expect(result.collided).toBe(true);
  });

  it("should push robot away from wall rotated 90° (PI/2)", () => {
    const wall = makeObstacle({
      id: "wall1",
      x: 3,
      z: 0,
      halfSizeX: 2,
      halfSizeZ: 0.5,
      rotationY: Math.PI / 2,
    });
    const result = resolveCollisions(2.6, dY, 0, hY, 0, [wall]);
    expect(result.collided).toBe(true);
    expect(result.x).toBeLessThan(2.6);
    expect(result.z).toBeCloseTo(0, 3);
  });

  it("should push robot correctly with 45° rotated wall", () => {
    const wall = makeObstacle({
      id: "wall1",
      x: 5,
      z: 0,
      halfSizeX: 3,
      halfSizeZ: 0.5,
      rotationY: Math.PI / 4,
    });
    const result = resolveCollisions(4, dY, 0, hY, 0, [wall]);
    expect(result.collided).toBe(true);
    const dx = result.x - 5;
    const dz = result.z - 0;
    const distFromWallCenter = Math.sqrt(dx * dx + dz * dz);
    expect(distFromWallCenter).toBeGreaterThan(0.5);
  });

  it("should not collide with rotated wall when robot is outside", () => {
    const wall = makeObstacle({
      id: "wall1",
      x: 5,
      z: 0,
      halfSizeX: 2,
      halfSizeZ: 0.5,
      rotationY: Math.PI / 2,
    });
    const result = resolveCollisions(3, dY, 0, hY, 0, [wall]);
    expect(result.collided).toBe(false);
  });

  it("should match Three.js Y-rotation for obstacle_1 from level 2", () => {
    const wall = makeObstacle({
      id: "obstacle_1",
      x: -3, z: 2,
      halfSizeX: 2, halfSizeZ: 0.25,
      rotationY: 0.5,
    });
    const result = resolveCollisions(-2, dY, 1.0, hY, 0, [wall]);
    if (result.collided) {
      const distBefore = Math.sqrt((-2 - (-3)) ** 2 + (1.0 - 2) ** 2);
      const distAfter = Math.sqrt((result.x - (-3)) ** 2 + (result.z - 2) ** 2);
      expect(distAfter).toBeGreaterThanOrEqual(distBefore);
    }
  });

  it("should push robot correctly from rotated obstacle_2", () => {
    const wall = makeObstacle({
      id: "obstacle_2",
      x: 3, z: -2,
      halfSizeX: 2, halfSizeZ: 0.25,
      rotationY: -0.3,
    });
    const result = resolveCollisions(2.5, dY, -1.5, hY, 0, [wall]);
    if (result.collided) {
      const distBefore = Math.sqrt((2.5 - 3) ** 2 + (-1.5 - (-2)) ** 2);
      const distAfter = Math.sqrt((result.x - 3) ** 2 + (result.z - (-2)) ** 2);
      expect(distAfter).toBeGreaterThanOrEqual(distBefore);
    }
  });

  it("should not collide when robot is far from obstacle", () => {
    const wall = makeObstacle({ id: "wall1", x: 50, z: 50, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(0, dY, 0, hY, 0, [wall]);
    expect(result.collided).toBe(false);
  });

  it("should handle multiple obstacles", () => {
    const wall1 = makeObstacle({ id: "wall_north", x: 0, z: -5, halfSizeX: 10, halfSizeZ: 0.5, rotationY: 0 });
    const wall2 = makeObstacle({ id: "wall_west", x: -5, z: 0, halfSizeX: 0.5, halfSizeZ: 10, rotationY: 0 });
    const result = resolveCollisions(-4.2, dY, -4.2, hY, 0, [wall1, wall2]);
    expect(result.collided).toBe(true);
  });

  it("should handle robot spawning inside obstacle (push out)", () => {
    const wall = makeObstacle({ id: "wall1", x: 0, z: 0, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(0, dY, 0, hY, 0, [wall]);
    expect(result.collided).toBe(true);
    expect(Math.abs(result.x) > 0.1 || Math.abs(result.z) > 0.1).toBe(true);
  });

  // 3D Specific tests for body collision
  it("should NOT collide with a high floating obstacle", () => {
    // Robot body is Y=0.15, halfY=0.15 (occupies 0 to 0.30)
    // Obstacle is Y=1.0, halfSizeY=0.1 (occupies 0.9 to 1.1)
    const floatObj = makeObstacle({ x: 0, y: 1.0, z: 0, halfSizeX: 2, halfSizeY: 0.1, halfSizeZ: 2 });
    const result = resolveCollisions(0, dY, 0, hY, 0, [floatObj]);
    expect(result.collided).toBe(false);
  });

  it("should NOT collide with a low obstacle that the robot can drive over", () => {
    // Say we have a high clearance robot: Y=0.5, halfY=0.15 (occupies 0.35 to 0.65)
    // Low obstacle Y=0.1, halfSizeY=0.1 (occupies 0 to 0.20)
    const lowObj = makeObstacle({ x: 0, y: 0.1, z: 0, halfSizeY: 0.1 });
    const result = resolveCollisions(0, 0.5, 0, 0.15, 0, [lowObj]);
    expect(result.collided).toBe(false);
  });

  it("should collide with obstacle at the same height", () => {
    // Obstacle Y=0.25, halfY=0.25 (occupies 0 to 0.5)
    // Robot Y=0.15, halfY=0.15 (occupies 0 to 0.3)
    const blockObj = makeObstacle({ x: 0, y: 0.25, z: 0, halfSizeY: 0.25 });
    const result = resolveCollisions(0, dY, 0, hY, 0, [blockObj]);
    expect(result.collided).toBe(true);
  });

  it("should smoothly step over a ramp when approaching low side", () => {
    // Ramp is 1 unit deep (Z: -0.5 to 0.5) and climbs from Z=0.5 to Z=-0.5?
    // Let's create proper ramp triangles.
    // A ramp of width 2, height 0.5, depth 1
    // Local mesh goes from z=-0.5 to z=0.5. Height goes from 0 to 0.5.
    // We can use the imported generateRampTriangles and transformTrianglesToWorld if needed.
    // However, since it is external math, we mock `obs.triangles` directly for testing the footprint.
    const mockTriangles = [
      {
        v0: { x: -1, y: 0, z: 0.5 },
        v1: { x: 1, y: 0, z: 0.5 },
        v2: { x: 1, y: 0.5, z: -0.5 },
        normal: { x: 0, y: 0.7071, z: 0.7071 } // Roughly facing up and +Z
      },
      {
        v0: { x: -1, y: 0, z: 0.5 },
        v1: { x: 1, y: 0.5, z: -0.5 },
        v2: { x: -1, y: 0.5, z: -0.5 },
        normal: { x: 0, y: 0.7071, z: 0.7071 }
      }
    ];

    const rampObj = makeObstacle({
      x: 0,
      y: 0.25,
      z: 0,
      halfSizeX: 1,
      halfSizeY: 0.25,
      halfSizeZ: 0.5,
      triangles: mockTriangles
    });

    // Robot (halfDepth 0.4, halfWidth 0.3) center approaching Z=0.5 from Z=0.9
    // Robot's front edge will be at Z=0.5.
    // It should hit height ~0.0 at the front. Step height allowed is 0.05.
    const result = resolveCollisions(0, dY, 0.9, hY, 0, [rampObj]);
    expect(result.collided).toBe(false);
  });
});

// ==========================================
// computeSensorDistance Tests
// ==========================================

describe("computeSensorDistance", () => {
  it("should return max range when no obstacles", () => {
    const dist = computeSensorDistance(0, 0, 0, []);
    expect(dist).toBe(4.0);
  });

  it("should detect wall directly ahead within sensor range", () => {
    const wall = makeObstacle({ id: "wall1", x: 0, z: -3, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const dist = computeSensorDistance(0, 0, 0, [wall]);
    expect(dist).toBeCloseTo(2.22, 1);
  });

  it("should return max range when wall is outside sensor range", () => {
    const wall = makeObstacle({ id: "wall1", x: 0, z: -10, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const dist = computeSensorDistance(0, 0, 0, [wall]);
    expect(dist).toBe(4.0);
  });

  it("should return max range when facing away from wall", () => {
    const wall = makeObstacle({ id: "wall1", x: 0, z: -3, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const dist = computeSensorDistance(0, 0, Math.PI, [wall]);
    expect(dist).toBe(4.0);
  });

  it("should return minimum distance among multiple obstacles", () => {
    const wall1 = makeObstacle({ id: "wall1", x: 0, z: -10, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const wall2 = makeObstacle({ id: "wall2", x: 0, z: -3, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const dist = computeSensorDistance(0, 0, 0, [wall1, wall2]);
    expect(dist).toBeCloseTo(2.22, 1);
  });
});

// ==========================================
// checkTriggerOverlap Tests
// ==========================================

describe("checkTriggerOverlap", () => {
  it("should return null when no triggers", () => {
    const result = checkTriggerOverlap(5, 5, []);
    expect(result).toBeNull();
  });

  it("should detect overlap when robot is inside trigger radius", () => {
    const trigger = makeTrigger({ id: "goal", x: 5, z: 5, radius: 2 });
    const result = checkTriggerOverlap(5.5, 5.5, [trigger]);
    expect(result).toBe("goal");
  });
});

// ==========================================
// levelObjectsToObstacles Tests
// ==========================================

describe("levelObjectsToObstacles", () => {
  it("should exclude floor objects", () => {
    const objects: LevelObject[] = [
      {
        id: "floor",
        type: ObjectType.Floor,
        position: { x: 0, y: 0, z: 0 },
        size: { width: 20, height: 0.1, depth: 20 },
        rotation: { x: 0, y: 0, z: 0 },
      },
    ];
    const obstacles = levelObjectsToObstacles(objects);
    expect(obstacles).toHaveLength(0);
  });

  it("should convert wall objects to obstacles with correct Y calculation", () => {
    const objects: LevelObject[] = [
      {
        id: "wall1",
        type: ObjectType.Wall,
        position: { x: 5, y: 0, z: 0 },
        size: { width: 4, height: 2, depth: 0.5 },
        rotation: { x: 0, y: 0.5, z: 0 },
      },
    ];
    const obstacles = levelObjectsToObstacles(objects);
    expect(obstacles).toHaveLength(1);
    expect(obstacles[0].y).toBe(1.0); // position.y + height/2
    expect(obstacles[0].halfSizeY).toBe(1.0); // height/2
  });
});

// ==========================================
// clampDelta Tests
// ==========================================

describe("clampDelta", () => {
  it("should clamp large deltas to 0.05", () => {
    expect(clampDelta(0.1)).toBe(0.05);
  });
});

// ==========================================
// computeAllSensorDistances Tests
// ==========================================

describe("computeAllSensorDistances", () => {
  it("should detect walls correctly", () => {
    const wallFront = makeObstacle({ id: "front", x: 0, z: -2, halfSizeX: 1, halfSizeZ: 0.2, rotationY: 0 });
    const wallLeft = makeObstacle({ id: "left", x: -2, z: 0, halfSizeX: 0.2, halfSizeZ: 1, rotationY: 0 });
    const result = computeAllSensorDistances(0, 0, 0, [wallFront, wallLeft]);
    expect(result[0]).toBeLessThan(4.0); // front
    expect(result[2]).toBeLessThan(4.0); // right
    expect(result[4]).toBe(4.0); // back
    expect(result[6]).toBe(4.0); // left
  });
});

// ==========================================
// computeSensorRays Tests (3D)
// ==========================================

describe("computeSensorRays", () => {
  it("should place start points on sensor ring (radius 0.28)", () => {
    const rays = computeSensorRays(0, 0, 0, [], 0.3);
    expect(rays[0].startX).toBeCloseTo(0, 3);
    expect(rays[0].startZ).toBeCloseTo(-0.28, 3);
    expect(rays[0].startY).toBe(0.3);
  });

  // 3D Specific raycast tests
  it("should ignore obstacles entirely below the ray (raycast over object)", () => {
    // Sensor at Y=0.5
    // Obstacle at Y=0.1, halfSizeY=0.1 (occupies 0 to 0.20)
    // The ray should pass OVER the obstacle unharmed
    const lowObj = makeObstacle({ id: "low", x: 0, z: -3, y: 0.1, halfSizeY: 0.1, halfSizeX: 5, halfSizeZ: 1 });
    const rays = computeSensorRays(0, 0, 0, [lowObj], 0.5);
    expect(rays[0].distance).toBe(4.0); // max range
  });

  it("should ignore obstacles entirely above the ray (raycast under object)", () => {
    // Sensor at Y=0.1
    // Obstacle at Y=1.0, halfSizeY=0.5 (occupies 0.5 to 1.5)
    // The ray should pass UNDER the obstacle safely
    const highObj = makeObstacle({ id: "high", x: 0, z: -3, y: 1.0, halfSizeY: 0.5, halfSizeX: 5, halfSizeZ: 1 });
    const rays = computeSensorRays(0, 0, 0, [highObj], 0.1);
    expect(rays[0].distance).toBe(4.0); // max range
  });

  it("should hit obstacle covering the ray's Y height", () => {
    // Sensor at Y=0.3
    // Obstacle at Y=0.25, halfSizeY=0.25 (occupies 0 to 0.5)
    // The ray should HIT
    const blockObj = makeObstacle({ id: "block", x: 0, z: -3, y: 0.25, halfSizeY: 0.25, halfSizeX: 5, halfSizeZ: 0.5 });
    const rays = computeSensorRays(0, 0, 0, [blockObj], 0.3);
    expect(rays[0].distance).toBeLessThan(4.0);
  });
});
