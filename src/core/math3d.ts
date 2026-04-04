import type { Vec3, Triangle } from "../types";

/**
 * Möller-Trumbore intersection algorithm for Ray vs Triangle.
 * @param originX, originY, originZ - Ray origin
 * @param dirX, dirY, dirZ - Ray direction (normalized)
 * @param tri - The triangle vertices
 * @returns The distance from origin to intersection point, or -1 if no intersection.
 */
export function rayVsTriangle(
  originX: number, originY: number, originZ: number,
  dirX: number, dirY: number, dirZ: number,
  tri: Triangle
): number {
  const EPSILON = 1e-8;
  const edge1X = tri.v1.x - tri.v0.x;
  const edge1Y = tri.v1.y - tri.v0.y;
  const edge1Z = tri.v1.z - tri.v0.z;

  const edge2X = tri.v2.x - tri.v0.x;
  const edge2Y = tri.v2.y - tri.v0.y;
  const edge2Z = tri.v2.z - tri.v0.z;

  // h = cross(dir, edge2)
  const hX = dirY * edge2Z - dirZ * edge2Y;
  const hY = dirZ * edge2X - dirX * edge2Z;
  const hZ = dirX * edge2Y - dirY * edge2X;

  const a = edge1X * hX + edge1Y * hY + edge1Z * hZ;
  if (a > -EPSILON && a < EPSILON) return -1; // Ray is parallel to triangle

  const f = 1.0 / a;
  const sX = originX - tri.v0.x;
  const sY = originY - tri.v0.y;
  const sZ = originZ - tri.v0.z;

  // u = f * dot(s, h)
  const u = f * (sX * hX + sY * hY + sZ * hZ);
  if (u < 0.0 || u > 1.0) return -1;

  // q = cross(s, edge1)
  const qX = sY * edge1Z - sZ * edge1Y;
  const qY = sZ * edge1X - sX * edge1Z;
  const qZ = sX * edge1Y - sY * edge1X;

  // v = f * dot(dir, q)
  const v = f * (dirX * qX + dirY * qY + dirZ * qZ);
  if (v < 0.0 || u + v > 1.0) return -1;

  // t = f * dot(edge2, q)
  // at this stage we can compute t to find out where the intersection point is on the line
  const t = f * (edge2X * qX + edge2Y * qY + edge2Z * qZ);
  if (t > EPSILON) return t; // ray intersection
  return -1;
}

/**
 * Generates the local-space triangles for a Ramp object (triangular prism).
 * Matches ExtrudeGeometry from Scene3D:
 * Bounding box is centered around (0,0,0) in our local physics space.
 */
export function generateRampTriangles(w: number, h: number, d: number): Triangle[] {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;

  const v0 = { x: -hw, y: -hh, z: -hd };
  const v1 = { x:  hw, y: -hh, z: -hd };
  const v2 = { x:  hw, y:  hh, z: -hd };
  const v3 = { x: -hw, y: -hh, z:  hd };
  const v4 = { x:  hw, y: -hh, z:  hd };
  const v5 = { x:  hw, y:  hh, z:  hd };

  return [
    // Bottom triangle (z = -hd)
    { v0, v1, v2 },
    // Top triangle (z = hd)
    { v0: v3, v1: v4, v2: v5 },
    // Bottom face (y = -hh) - two triangles
    { v0: v0, v1: v3, v2: v4 },
    { v0: v0, v1: v4, v2: v1 },
    // Vertical back face (x = hw) - two triangles
    { v0: v1, v1: v4, v2: v5 },
    { v0: v1, v1: v5, v2: v2 },
    // Slanted front face - two triangles
    { v0: v0, v1: v2, v2: v5 }, // Should be v0, v2, v5? wait, we want a quad: v0, v2, v5, v3.
    { v0: v0, v1: v5, v2: v3 },
  ];
}

/**
 * Rotates and translates local triangles to world space.
 */
export function transformTrianglesToWorld(
  triangles: Triangle[],
  posX: number, posY: number, posZ: number,
  rotY: number
): Triangle[] {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);

  const rotateAndTranslate = (v: Vec3) => {
    // Three.js Y rotation matches this transformation logic
    const rx = v.x * cosR + v.z * sinR; // Wait, typical Three Y rot is: x = x*cos + z*sin, z = -x*sin + z*cos
    const rz = -v.x * sinR + v.z * cosR;
    return {
      x: rx + posX,
      y: v.y + posY,
      z: rz + posZ
    };
  };

  return triangles.map(tri => ({
    v0: rotateAndTranslate(tri.v0),
    v1: rotateAndTranslate(tri.v1),
    v2: rotateAndTranslate(tri.v2)
  }));
}
