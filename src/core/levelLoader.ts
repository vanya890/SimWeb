// ==========================================
// EduRoboSim — Level Loader (YAML)
// ==========================================

import yaml from "js-yaml";
import type { Level, LevelObject } from "../types";
import { ObjectType } from "../types";
import { logger } from "../utils/logger";

const OBJECT_TYPE_MAP: Record<string, ObjectType> = {
  floor: ObjectType.Floor,
  wall: ObjectType.Wall,
  ramp: ObjectType.Ramp,
  bump: ObjectType.Bump,
  trigger: ObjectType.Trigger,
  start: ObjectType.Start,
  line: ObjectType.Line,
};

const DEFAULT_COLORS: Record<ObjectType, string> = {
  [ObjectType.Floor]: "#808080",
  [ObjectType.Wall]: "#2c3e50",
  [ObjectType.Ramp]: "#e67e22",
  [ObjectType.Bump]: "#95a5a6",
  [ObjectType.Trigger]: "#27ae60",
  [ObjectType.Start]: "#3498db",
  [ObjectType.Line]: "#000000",
};

function validateObject(obj: unknown): LevelObject | null {
  if (!obj || typeof obj !== "object") return null;
  const o = obj as Record<string, unknown>;

  if (typeof o.type !== "string" || !OBJECT_TYPE_MAP[o.type]) {
    logger.warn("LevelLoader", `Unknown object type: ${String(o.type)}`);
    return null;
  }

  const type = OBJECT_TYPE_MAP[o.type];
  const id = typeof o.id === "string" ? o.id : `obj_${Math.random().toString(36).slice(2, 8)}`;
  const position = typeof o.position === "object" ? (o.position as { x: number; y: number; z: number }) : { x: 0, y: 0, z: 0 };
  const size = typeof o.size === "object" ? (o.size as { width: number; height: number; depth: number }) : { width: 1, height: 1, depth: 1 };
  const rotation = typeof o.rotation === "object" ? (o.rotation as { x: number; y: number; z: number }) : { x: 0, y: 0, z: 0 };

  return {
    id,
    type,
    position: { x: position.x ?? 0, y: position.y ?? 0, z: position.z ?? 0 },
    size: { width: size.width ?? 1, height: size.height ?? 1, depth: size.depth ?? 1 },
    rotation: { x: rotation.x ?? 0, y: rotation.y ?? 0, z: rotation.z ?? 0 },
    color: typeof o.color === "string" ? o.color : DEFAULT_COLORS[type],
    triggerAction: typeof o.triggerAction === "string" ? o.triggerAction : undefined,
    requiredStationaryTime: o.requiredStationaryTime !== undefined ? Number(o.requiredStationaryTime) : undefined,
  };
}

export function parseLevelYaml(content: string): Level | null {
  try {
    const data = yaml.load(content);
    if (!data || typeof data !== "object") {
      logger.error("LevelLoader", "Invalid YAML: not an object");
      return null;
    }

    const d = data as Record<string, unknown>;

    const objectsRaw = Array.isArray(d.objects) ? d.objects : [];
    const objects: LevelObject[] = [];
    for (const obj of objectsRaw) {
      const validated = validateObject(obj);
      if (validated) objects.push(validated);
    }

    const robotConfig = typeof d.robot === "object" ? (d.robot as Record<string, unknown>) : {};
    const robotPos = typeof robotConfig.position === "object" ? (robotConfig.position as { x: number; y: number; z: number }) : { x: 0, y: 0.5, z: 0 };

    const level: Level = {
      id: typeof d.id === "string" ? d.id : "unknown",
      name: typeof d.name === "string" ? d.name : "Unnamed Level",
      description: typeof d.description === "string" ? d.description : "",
      instructionFile: typeof d.instructionFile === "string" ? d.instructionFile : undefined,
      robot: {
        position: { x: robotPos.x ?? 0, y: robotPos.y ?? 0.5, z: robotPos.z ?? 0 },
        rotation: typeof robotConfig.rotation === "number" ? robotConfig.rotation : 0,
      },
      objects,
      winCondition: d.winCondition ? {
        type: (d.winCondition as Record<string, unknown>).type === "reach_trigger" ? "reach_trigger" : "complete_path",
        triggerId: typeof (d.winCondition as Record<string, unknown>).triggerId === "string"
          ? (d.winCondition as Record<string, unknown>).triggerId as string
          : undefined,
      } : undefined,
      constraints: d.constraints ? {
        allowedCommands: Array.isArray((d.constraints as any).allowedCommands) ? (d.constraints as any).allowedCommands : undefined,
        forbiddenCommands: Array.isArray((d.constraints as any).forbiddenCommands) ? (d.constraints as any).forbiddenCommands : undefined,
      } : undefined,
    };

    logger.info("LevelLoader", `Loaded level: ${level.name}`, { objects: objects.length });
    return level;
  } catch (err: unknown) {
    logger.error("LevelLoader", "Failed to parse YAML", {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export function serializeLevel(level: Level): string {
  const data = {
    id: level.id,
    name: level.name,
    description: level.description,
    instructionFile: level.instructionFile,
    robot: {
      position: level.robot.position,
      rotation: level.robot.rotation,
    },
    objects: level.objects.map((obj) => ({
      id: obj.id,
      type: obj.type,
      position: obj.position,
      size: obj.size,
      rotation: obj.rotation,
      color: obj.color,
      triggerAction: obj.triggerAction,
      requiredStationaryTime: obj.requiredStationaryTime,
    })),
    winCondition: level.winCondition,
    constraints: level.constraints,
  };

  return yaml.dump(data, { indent: 2, lineWidth: 120 });
}
