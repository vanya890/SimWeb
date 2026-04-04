import { describe, it, expect } from "vitest";
import { rayVsTriangle, generateRampTriangles, transformTrianglesToWorld } from "../math3d";

describe("math3d - Möller-Trumbore rayVsTriangle", () => {
  const tri = {
    v0: { x: -1, y: 0, z: -1 },
    v1: { x: 1, y: 0, z: -1 },
    v2: { x: 0, y: 1, z: -1 }, // a triangle on z=-1 plane
  };

  it("should detect intersection directly through the triangle", () => {
    // origin at (0, 0.5, 0), ray in -Z direction
    const dist = rayVsTriangle(0, 0.5, 0, 0, 0, -1, tri);
    expect(dist).toBeCloseTo(1.0);
  });

  it("should return -1 when ray misses the triangle", () => {
    // origin at (2, 2, 0), stray ray
    const dist = rayVsTriangle(2, 2, 0, 0, 0, -1, tri);
    expect(dist).toBe(-1);
  });

  it("should return -1 if triangle is behind the origin", () => {
    // ray points +Z
    const dist = rayVsTriangle(0, 0.5, 0, 0, 0, 1, tri);
    expect(dist).toBe(-1);
  });

  it("should return -1 if ray is parallel to the triangle", () => {
    // ray points +X (parallel to z=-1 plane)
    const dist = rayVsTriangle(0, 0.5, -1, 1, 0, 0, tri);
    expect(dist).toBe(-1);
  });
});

describe("math3d - generateRampTriangles", () => {
  it("should generate 8 triangles for a triangular prism (ramp)", () => {
    const tris = generateRampTriangles(2, 1, 4);
    expect(tris).toHaveLength(8);
  });
});

describe("math3d - transformTrianglesToWorld", () => {
  it("should translate triangles to the correct position", () => {
    const localTris = [
      {
        v0: { x: 0, y: 0, z: 0 },
        v1: { x: 1, y: 0, z: 0 },
        v2: { x: 0, y: 1, z: 0 },
      }
    ];

    const worldTris = transformTrianglesToWorld(localTris, 5, 2, -3, 0);
    expect(worldTris[0].v0.x).toBeCloseTo(5);
    expect(worldTris[0].v0.y).toBeCloseTo(2);
    expect(worldTris[0].v0.z).toBeCloseTo(-3);
  });
});
