// ==========================================
// EduRoboSim — Level Loader Tests
// ==========================================

import { describe, it, expect } from "vitest";
import { parseLevelYaml, serializeLevel } from "../levelLoader";
import { ObjectType } from "../../types";

describe("LevelLoader", () => {
  it("should parse a valid level YAML", () => {
    const yaml = `
id: test_level
name: "Test Level"
description: "A test level"
robot:
  position:
    x: 0
    y: 0.5
    z: 0
  rotation: 0
objects:
  - id: floor
    type: floor
    position:
      x: 0
      y: 0
      z: 0
    size:
      width: 10
      height: 0.1
      depth: 10
    rotation:
      x: 0
      y: 0
      z: 0
    color: "#808080"
  - id: wall1
    type: wall
    position:
      x: -5
      y: 0
      z: 0
    size:
      width: 0.5
      height: 2
      depth: 10
    rotation:
      x: 0
      y: 0
      z: 0
    color: "#2c3e50"
winCondition:
  type: reach_trigger
  triggerId: goal
`;

    const level = parseLevelYaml(yaml);

    expect(level).not.toBeNull();
    expect(level!.id).toBe("test_level");
    expect(level!.name).toBe("Test Level");
    expect(level!.robot.position).toEqual({ x: 0, y: 0.5, z: 0 });
    expect(level!.objects.length).toBe(2);
    expect(level!.objects[0].type).toBe(ObjectType.Floor);
    expect(level!.objects[1].type).toBe(ObjectType.Wall);
  });

  it("should handle invalid YAML gracefully", () => {
    const result = parseLevelYaml("{{invalid yaml:::}}");
    expect(result).toBeNull();
  });

  it("should handle empty objects array", () => {
    const yaml = `
id: empty
name: "Empty Level"
robot:
  position: {x: 0, y: 0.5, z: 0}
objects: []
`;
    const level = parseLevelYaml(yaml);
    expect(level).not.toBeNull();
    expect(level!.objects.length).toBe(0);
  });

  it("should reject unknown object types", () => {
    const yaml = `
id: bad
name: "Bad"
objects:
  - id: bad_obj
    type: unknown_type
    position: {x: 0, y: 0, z: 0}
    size: {width: 1, height: 1, depth: 1}
    rotation: {x: 0, y: 0, z: 0}
`;
    const level = parseLevelYaml(yaml);
    expect(level).not.toBeNull();
    expect(level!.objects.length).toBe(0);
  });

  it("should serialize and deserialize roundtrip", () => {
    const yaml = `
id: roundtrip
name: "Roundtrip Test"
description: "Test serialization"
robot:
  position: {x: 1, y: 2, z: 3}
  rotation: 45
objects:
  - id: floor
    type: floor
    position: {x: 0, y: 0, z: 0}
    size: {width: 10, height: 0.1, depth: 10}
    rotation: {x: 0, y: 0, z: 0}
    color: "#808080"
`;

    const level = parseLevelYaml(yaml);
    expect(level).not.toBeNull();

    const serialized = serializeLevel(level!);
    const reParsed = parseLevelYaml(serialized);

    expect(reParsed).not.toBeNull();
    expect(reParsed!.id).toBe(level!.id);
    expect(reParsed!.name).toBe(level!.name);
    expect(reParsed!.objects.length).toBe(level!.objects.length);
  });

  it("should provide default color for objects", () => {
    const yaml = `
id: defaults
name: "Defaults"
objects:
  - id: obj1
    type: trigger
    position: {x: 0, y: 0, z: 0}
    size: {width: 1, height: 1, depth: 1}
    rotation: {x: 0, y: 0, z: 0}
`;
    const level = parseLevelYaml(yaml);
    expect(level!.objects[0].color).toBe("#27ae60");
  });
});
