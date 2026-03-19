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
    z: 0,
    halfSizeX: 2,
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

// ==========================================
// resolveCollisions Tests
// ==========================================

describe("resolveCollisions", () => {
  it("should not modify position when no obstacles", () => {
    const result = resolveCollisions(5, 5, 0, []);
    expect(result.x).toBe(5);
    expect(result.z).toBe(5);
    expect(result.collided).toBe(false);
  });

  it("should stop robot at axis-aligned wall (moving in +X)", () => {
    // Wall at x=5, z=0, halfSizeX=2, halfSizeZ=2
    // Robot at x=0, halfWidth=0.3
    // Robot should stop at x = 5 - 2 - 0.3 = 2.7
    const wall = makeObstacle({ id: "wall1", x: 5, z: 0, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(3, 0, 0, [wall]);
    expect(result.x).toBeCloseTo(2.7, 2);
    expect(result.z).toBe(0);
    expect(result.collided).toBe(true);
  });

  it("should stop robot at axis-aligned wall (moving in -X)", () => {
    const wall = makeObstacle({ id: "wall1", x: -5, z: 0, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(-3, 0, 0, [wall]);
    expect(result.x).toBeCloseTo(-2.7, 2);
    expect(result.collided).toBe(true);
  });

  it("should stop robot at axis-aligned wall (moving in +Z)", () => {
    const wall = makeObstacle({ id: "wall1", x: 0, z: 5, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(0, 3, 0, [wall]);
    expect(result.z).toBeCloseTo(2.6, 2); // 5 - 2 - 0.4
    expect(result.collided).toBe(true);
  });

  it("should slide along wall when moving diagonally", () => {
    // Wall on right side at x=5, z=0, halfSizeX=2, halfSizeZ=10 (tall wall extending in Z)
    const wall = makeObstacle({ id: "wall1", x: 5, z: 0, halfSizeX: 2, halfSizeZ: 10, rotationY: 0 });
    // Robot moves diagonally: desired x=4, z=3 (inside wall's Z range)
    const result = resolveCollisions(4, 3, 0, [wall]);
    // X should be pushed back to wall surface, Z should pass through
    expect(result.x).toBeCloseTo(2.7, 2);
    expect(result.z).toBeCloseTo(3, 1); // Z movement should be preserved (sliding)
    expect(result.collided).toBe(true);
  });

  it("should push robot away from wall rotated 90° (PI/2)", () => {
    // Wall at x=3, z=0, halfSizeX=2 (local X), halfSizeZ=0.5 (local Z)
    // rotated by PI/2: local X axis → world -Z, local Z axis → world +X
    // World X-extent = [3-0.5, 3+0.5] = [2.5, 3.5], Z-extent = [-2, 2]
    // Robot at (2.6, 0) overlaps in X; push should be away from wall center
    const wall = makeObstacle({
      id: "wall1",
      x: 3,
      z: 0,
      halfSizeX: 2,
      halfSizeZ: 0.5,
      rotationY: Math.PI / 2,
    });
    const result = resolveCollisions(2.6, 0, 0, [wall]);
    expect(result.collided).toBe(true);
    // Push should move robot away from wall center (x=3)
    expect(result.x).toBeLessThan(2.6);
    // Z should be unchanged
    expect(result.z).toBeCloseTo(0, 3);
  });

  it("should push robot correctly with 45° rotated wall", () => {
    // Wall at x=5, z=0, halfSizeX=3, halfSizeZ=0.5, rotated 45°
    // Local +X axis points at ~45° world CW from +X, local +Z at ~135°
    // The wall is thin (halfSizeZ=0.5) along local Z, long along local X
    const wall = makeObstacle({
      id: "wall1",
      x: 5,
      z: 0,
      halfSizeX: 3,
      halfSizeZ: 0.5,
      rotationY: Math.PI / 4,
    });
    const result = resolveCollisions(4, 0, 0, [wall]);
    expect(result.collided).toBe(true);
    // Robot should be pushed away from wall center, not towards it
    const dx = result.x - 5;
    const dz = result.z - 0;
    const distFromWallCenter = Math.sqrt(dx * dx + dz * dz);
    expect(distFromWallCenter).toBeGreaterThan(0.5);
  });

  it("should not collide with rotated wall when robot is outside", () => {
    // Wall at x=5, z=0, rotated 90°, thin in local Z
    // World extent: X=[4.5, 5.5], Z=[-2, 2]
    // Robot at x=3 → outside (3 < 4.5), should not collide
    const wall = makeObstacle({
      id: "wall1",
      x: 5,
      z: 0,
      halfSizeX: 2,
      halfSizeZ: 0.5,
      rotationY: Math.PI / 2,
    });
    const result = resolveCollisions(3, 0, 0, [wall]);
    expect(result.collided).toBe(false);
    expect(result.x).toBe(3);
    expect(result.z).toBe(0);
  });

  it("should match Three.js Y-rotation for obstacle_1 from level 2 (rotationY=0.5)", () => {
    // obstacle_1: x=-3, z=2, width=4, depth=0.5, rotation.y=0.5
    const wall = makeObstacle({
      id: "obstacle_1",
      x: -3, z: 2,
      halfSizeX: 2, halfSizeZ: 0.25,
      rotationY: 0.5,
    });
    // Robot at (-2, 1.0): if collides, must be pushed AWAY from wall center (-3, 2)
    const result = resolveCollisions(-2, 1.0, 0, [wall]);
    if (result.collided) {
      const distBefore = Math.sqrt((-2 - (-3)) ** 2 + (1.0 - 2) ** 2);
      const distAfter = Math.sqrt((result.x - (-3)) ** 2 + (result.z - 2) ** 2);
      expect(distAfter).toBeGreaterThanOrEqual(distBefore);
    }
  });

  it("should push robot correctly from rotated obstacle_2 (rotationY=-0.3)", () => {
    // obstacle_2: x=3, z=-2, width=4, depth=0.5, rotation.y=-0.3
    const wall = makeObstacle({
      id: "obstacle_2",
      x: 3, z: -2,
      halfSizeX: 2, halfSizeZ: 0.25,
      rotationY: -0.3,
    });
    // Robot at (2.0, -2.0) heading in -Z: this is near the wall
    const result = resolveCollisions(2.5, -1.5, 0, [wall]);
    // If collision occurs, robot should be pushed AWAY from wall center (3, -2)
    if (result.collided) {
      const distBefore = Math.sqrt((2.5 - 3) ** 2 + (-1.5 - (-2)) ** 2);
      const distAfter = Math.sqrt((result.x - 3) ** 2 + (result.z - (-2)) ** 2);
      expect(distAfter).toBeGreaterThanOrEqual(distBefore);
    }
  });

  it("should not collide when robot is far from obstacle", () => {
    const wall = makeObstacle({ id: "wall1", x: 50, z: 50, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(0, 0, 0, [wall]);
    expect(result.x).toBe(0);
    expect(result.z).toBe(0);
    expect(result.collided).toBe(false);
  });

  it("should handle multiple obstacles", () => {
    // Two perpendicular walls forming a corner, robot trying to enter corner
    // North wall: spans x=[-10,10], z center=-5, halfSizeZ=0.5 → z range [-5.5, -4.5]
    // West wall: x center=-5, halfSizeX=0.5 → x range [-5.5, -4.5], spans z=[-10,10]
    const wall1 = makeObstacle({ id: "wall_north", x: 0, z: -5, halfSizeX: 10, halfSizeZ: 0.5, rotationY: 0 });
    const wall2 = makeObstacle({ id: "wall_west", x: -5, z: 0, halfSizeX: 0.5, halfSizeZ: 10, rotationY: 0 });
    // Robot desired position right at the corner: x=-4.2, z=-4.2
    // This puts robot overlapping both walls
    const result = resolveCollisions(-4.2, -4.2, 0, [wall1, wall2]);
    expect(result.collided).toBe(true);
  });

  it("should handle robot spawning inside obstacle (push out)", () => {
    // Robot spawns inside a wall
    const wall = makeObstacle({ id: "wall1", x: 0, z: 0, halfSizeX: 2, halfSizeZ: 2, rotationY: 0 });
    const result = resolveCollisions(0, 0, 0, [wall]);
    expect(result.collided).toBe(true);
    // Robot should be pushed out
    expect(Math.abs(result.x) > 0.1 || Math.abs(result.z) > 0.1).toBe(true);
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
    // Wall at z=-3, robot at origin facing -Z (rotation=0)
    // Sensor is at ring radius (0.28m) ahead of center, so distance = (3 - 0.5) - 0.28 = 2.22
    const wall = makeObstacle({ id: "wall1", x: 0, z: -3, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const dist = computeSensorDistance(0, 0, 0, [wall]);
    expect(dist).toBeCloseTo(2.22, 1);
  });

  it("should return max range when wall is outside sensor range", () => {
    // Wall at z=-10, robot facing -Z, distance > MAX_SENSOR_RANGE
    const wall = makeObstacle({ id: "wall1", x: 0, z: -10, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const dist = computeSensorDistance(0, 0, 0, [wall]);
    expect(dist).toBe(4.0);
  });

  it("should return max range when facing away from wall", () => {
    const wall = makeObstacle({ id: "wall1", x: 0, z: -3, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    // Robot facing +Z (rotation = PI), wall is at -Z → not detected
    const dist = computeSensorDistance(0, 0, Math.PI, [wall]);
    expect(dist).toBe(4.0);
  });

  it("should detect axis-aligned wall ahead", () => {
    // Wall at z=-3, robot facing -Z (rotation=0)
    const wall = makeObstacle({
      id: "wall1",
      x: 0,
      z: -3,
      halfSizeX: 5,
      halfSizeZ: 0.5,
      rotationY: 0,
    });
    const dist = computeSensorDistance(0, 0, 0, [wall]);
    expect(dist).toBeGreaterThan(0);
    expect(dist).toBeLessThan(4.0);
  });

  it("should return minimum distance among multiple obstacles", () => {
    const wall1 = makeObstacle({ id: "wall1", x: 0, z: -10, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const wall2 = makeObstacle({ id: "wall2", x: 0, z: -3, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const dist = computeSensorDistance(0, 0, 0, [wall1, wall2]);
    expect(dist).toBeCloseTo(2.22, 1); // near face of wall2 at z=-2.5 minus ring offset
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

  it("should return null when robot is outside trigger radius", () => {
    const trigger = makeTrigger({ id: "goal", x: 5, z: 5, radius: 1 });
    const result = checkTriggerOverlap(10, 10, [trigger]);
    expect(result).toBeNull();
  });

  it("should return first overlapping trigger", () => {
    const trigger1 = makeTrigger({ id: "t1", x: 5, z: 5, radius: 2 });
    const trigger2 = makeTrigger({ id: "t2", x: 5, z: 5, radius: 1 });
    const result = checkTriggerOverlap(5, 5, [trigger1, trigger2]);
    expect(result).toBe("t1");
  });

  it("should handle robot at trigger edge", () => {
    const trigger = makeTrigger({ id: "goal", x: 0, z: 0, radius: 2 });
    // Robot radius ~0.6, so at distance 2.5 should still overlap
    const result = checkTriggerOverlap(2.5, 0, [trigger]);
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

  it("should exclude trigger objects", () => {
    const objects: LevelObject[] = [
      {
        id: "trigger1",
        type: ObjectType.Trigger,
        position: { x: 5, y: 0.1, z: 5 },
        size: { width: 2, height: 0.1, depth: 2 },
        rotation: { x: 0, y: 0, z: 0 },
      },
    ];
    const obstacles = levelObjectsToObstacles(objects);
    expect(obstacles).toHaveLength(0);
  });

  it("should convert wall objects to obstacles", () => {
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
    expect(obstacles[0].id).toBe("wall1");
    expect(obstacles[0].x).toBe(5);
    expect(obstacles[0].z).toBe(0);
    expect(obstacles[0].halfSizeX).toBe(2);
    expect(obstacles[0].halfSizeZ).toBe(0.25);
    expect(obstacles[0].rotationY).toBe(0.5);
  });

  it("should convert bump objects to obstacles", () => {
    const objects: LevelObject[] = [
      {
        id: "bump1",
        type: ObjectType.Bump,
        position: { x: 0, y: 0, z: 3 },
        size: { width: 1, height: 0.3, depth: 1 },
        rotation: { x: 0, y: 0, z: 0 },
      },
    ];
    const obstacles = levelObjectsToObstacles(objects);
    expect(obstacles).toHaveLength(1);
    expect(obstacles[0].halfSizeX).toBe(0.5);
  });

  it("should convert ramp objects to obstacles", () => {
    const objects: LevelObject[] = [
      {
        id: "ramp1",
        type: ObjectType.Ramp,
        position: { x: -6, y: 0, z: -6 },
        size: { width: 3, height: 1, depth: 2 },
        rotation: { x: 0, y: 0.3, z: 0 },
      },
    ];
    const obstacles = levelObjectsToObstacles(objects);
    expect(obstacles).toHaveLength(1);
    expect(obstacles[0].rotationY).toBe(0.3);
  });

  it("should exclude start markers", () => {
    const objects: LevelObject[] = [
      {
        id: "start1",
        type: ObjectType.Start,
        position: { x: 0, y: 0, z: 0 },
        size: { width: 1, height: 0.1, depth: 1 },
        rotation: { x: 0, y: 0, z: 0 },
      },
    ];
    const obstacles = levelObjectsToObstacles(objects);
    expect(obstacles).toHaveLength(0);
  });
});

// ==========================================
// levelObjectsToTriggers Tests
// ==========================================

describe("levelObjectsToTriggers", () => {
  it("should convert trigger objects", () => {
    const objects: LevelObject[] = [
      {
        id: "goal",
        type: ObjectType.Trigger,
        position: { x: 5, y: 0.1, z: -5 },
        size: { width: 2, height: 0.1, depth: 2 },
        rotation: { x: 0, y: 0, z: 0 },
        triggerAction: "complete",
      },
    ];
    const triggers = levelObjectsToTriggers(objects);
    expect(triggers).toHaveLength(1);
    expect(triggers[0].id).toBe("goal");
    expect(triggers[0].x).toBe(5);
    expect(triggers[0].z).toBe(-5);
    expect(triggers[0].radius).toBe(1); // width/2
    expect(triggers[0].triggerAction).toBe("complete");
  });

  it("should exclude non-trigger objects", () => {
    const objects: LevelObject[] = [
      {
        id: "wall1",
        type: ObjectType.Wall,
        position: { x: 0, y: 0, z: 0 },
        size: { width: 4, height: 2, depth: 0.5 },
        rotation: { x: 0, y: 0, z: 0 },
      },
    ];
    const triggers = levelObjectsToTriggers(objects);
    expect(triggers).toHaveLength(0);
  });
});

// ==========================================
// clampDelta Tests
// ==========================================

describe("clampDelta", () => {
  it("should pass through small deltas", () => {
    expect(clampDelta(0.016)).toBe(0.016);
    expect(clampDelta(0.033)).toBe(0.033);
  });

  it("should clamp large deltas to 0.05", () => {
    expect(clampDelta(0.1)).toBe(0.05);
    expect(clampDelta(1.0)).toBe(0.05);
    expect(clampDelta(5.0)).toBe(0.05);
  });

  it("should handle zero delta", () => {
    expect(clampDelta(0)).toBe(0);
  });
});

// ==========================================
// computeAllSensorDistances Tests
// ==========================================

describe("computeAllSensorDistances", () => {
  it("should return all max range when no obstacles", () => {
    const result = computeAllSensorDistances(0, 0, 0, []);
    expect(result).toHaveLength(8);
    expect(result.every((d) => d === 4.0)).toBe(true);
  });

  it("should detect wall with front sensor (index 0)", () => {
    // Wall at z=-3, robot at origin facing -Z (rotation=0)
    // Sensor originates from ring radius (0.28m ahead), near face at z=-2.5
    // Distance = (3 - 0.5) - 0.28 = 2.22m
    const wall = makeObstacle({ id: "wall1", x: 0, z: -3, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const result = computeAllSensorDistances(0, 0, 0, [wall]);
    expect(result[0]).toBeCloseTo(2.22, 1); // front sensor
    expect(result[4]).toBe(4.0); // back sensor should not see it
  });

  it("should detect wall with right sensor (index 2)", () => {
    // Sensor 2 = 90° offset from forward. Robot rotation=0 faces -Z.
    // 90° CW from -Z = -X direction. Wall at x=-3, near face at x=-2.5.
    // Distance = 2.5 - 0.28 = 2.22m
    const wall = makeObstacle({ id: "wall1", x: -3, z: 0, halfSizeX: 0.5, halfSizeZ: 5, rotationY: 0 });
    const result = computeAllSensorDistances(0, 0, 0, [wall]);
    expect(result[2]).toBeCloseTo(2.22, 1); // right sensor at 90° (points -X)
    expect(result[6]).toBe(4.0); // left sensor (270° = +X) should not see it
  });

  it("should detect wall with back sensor (index 4)", () => {
    // Wall at z=3, robot at origin facing -Z. Back sensor points +Z (180°).
    // Near face at z=2.5. Distance = 2.5 - 0.28 = 2.22m.
    const wall = makeObstacle({ id: "wall1", x: 0, z: 3, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const result = computeAllSensorDistances(0, 0, 0, [wall]);
    expect(result[4]).toBeCloseTo(2.22, 1); // back sensor at 180°
    expect(result[0]).toBe(4.0); // front sensor should not see it
  });

  it("should return different values for different sensors with multiple obstacles", () => {
    const wallFront = makeObstacle({ id: "front", x: 0, z: -2, halfSizeX: 1, halfSizeZ: 0.2, rotationY: 0 });
    const wallLeft = makeObstacle({ id: "left", x: -2, z: 0, halfSizeX: 0.2, halfSizeZ: 1, rotationY: 0 });
    const result = computeAllSensorDistances(0, 0, 0, [wallFront, wallLeft]);
    expect(result[0]).toBeLessThan(4.0); // front sees wallFront
    expect(result[2]).toBeLessThan(4.0); // right sensor (90° CW from -Z = -X) sees wallLeft
    expect(result[4]).toBe(4.0); // back sees nothing
    expect(result[6]).toBe(4.0); // left sensor (270° = +X) sees nothing
  });
});

// ==========================================
// computeSensorRays Tests (3D)
// ==========================================

describe("computeSensorRays", () => {
  it("should return 8 rays with correct 3D coordinates", () => {
    const rays = computeSensorRays(0, 0, 0, [], 0.3);
    expect(rays).toHaveLength(8);

    // All rays should have same Y (sensorY)
    for (const ray of rays) {
      expect(ray.startY).toBe(0.3);
      expect(ray.endY).toBe(0.3);
      expect(typeof ray.startX).toBe("number");
      expect(typeof ray.startZ).toBe("number");
      expect(typeof ray.endX).toBe("number");
      expect(typeof ray.endZ).toBe("number");
      expect(typeof ray.distance).toBe("number");
    }
  });

  it("should place start points on sensor ring (radius 0.28)", () => {
    // Robot at (0,0), rotation=0 (faces -Z)
    const rays = computeSensorRays(0, 0, 0, [], 0.3);

    // Front sensor (index 0, angle 0°): starts at (0, 0.3, -0.28)
    expect(rays[0].startX).toBeCloseTo(0, 3);
    expect(rays[0].startZ).toBeCloseTo(-0.28, 3);
    expect(rays[0].startY).toBe(0.3);

    // Right sensor (index 2, angle 90°): direction is -X (CW from -Z)
    // start = ( -0.28, 0.3, 0 )
    expect(rays[2].startX).toBeCloseTo(-0.28, 3);
    expect(rays[2].startZ).toBeCloseTo(0, 3);

    // Back sensor (index 4, angle 180°): direction is +Z
    // start = (0, 0.3, 0.28)
    expect(rays[4].startX).toBeCloseTo(0, 3);
    expect(rays[4].startZ).toBeCloseTo(0.28, 3);
  });

  it("should compute end points at correct distance", () => {
    // Wall directly in front at z=-3, near face at z=-2.5
    // With ring offset (0.28), the ray travels: 4.0 - (2.5) - 0.28 = 2.22? Wait no, we need exact intersection distance
    // Actually: wall near face = -3 + 0.5 = -2.5.
    // Ray origin at (0, ?, -0.28). Direction -Z.
    // Distance = 2.5 - 0.28 = 2.22.
    const wall = makeObstacle({ id: "wall1", x: 0, z: -3, halfSizeX: 5, halfSizeZ: 0.5, rotationY: 0 });
    const rays = computeSensorRays(0, 0, 0, [wall], 0.3);
    const frontRay = rays[0];

    // Front ray should go to z = -0.28 - 2.22 = -2.5
    expect(frontRay.endZ).toBeCloseTo(-2.5, 2);
    expect(frontRay.endY).toBe(0.3);
    expect(frontRay.distance).toBeCloseTo(2.22, 2);
  });

  it("should respect sensorY for all coordinates", () => {
    const sensorY = 0.5;
    const rays = computeSensorRays(1, 2, Math.PI / 4, [], sensorY);
    for (const ray of rays) {
      expect(ray.startY).toBe(sensorY);
      expect(ray.endY).toBe(sensorY);
    }
  });

  it("should handle no obstacles (max range)", () => {
    const rays = computeSensorRays(0, 0, 0, [], 0.3);
    const maxRange = 4.0;
    for (const ray of rays) {
      expect(ray.distance).toBe(maxRange);
    }
  });
});
