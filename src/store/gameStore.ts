// ==========================================
// EduRoboSim — Game State Store (Zustand)
// ==========================================

import { create } from "zustand";
import type { Level, SensorData, Vec3, RobotType, SensorRay, LevelObject } from "../types";
import { logger } from "../utils/logger";

interface GameStore {
  // Level state
  currentLevel: Level | null;
  levels: Level[];

  // Simulation state
  isRunning: boolean;
  isPaused: boolean;
  isCompleted: boolean;

  // Robot state
  selectedRobot: RobotType;
  robotPosition: Vec3;
  robotRotation: number;
  robotPitch: number;
  robotRoll: number;
  robotTrail: Vec3[];
  sensorData: SensorData;
  motorSpeeds: { left: number; right: number };

  // Editor state
  editorCode: string;
  consoleOutput: string[];

  // UI state
  activeView: "start" | "menu" | "simulator" | "editor";
  showInstructions: boolean;
  instructionsContent: string;
  showSensorRays: boolean;
  showColliders: boolean;
  trailMaxLength: number;
  lastResetTime: number;
  manualControl: boolean;

  // Editor (Map) state
  activeLevelEditor: Level | null;
  selectedObjectId: string | null;

  // Actions
  setLevel: (level: Level) => void;
  addLevel: (level: Level) => void;
  setLevels: (levels: Level[]) => void;
  startSimulation: () => void;
  stopSimulation: () => void;
  pauseSimulation: () => void;
  resumeSimulation: () => void;
  completeLevel: () => void;
  resetSimulation: () => void;

  updateRobotPosition: (pos: Vec3) => void;
  updateRobotRotation: (rot: number) => void;
  updateRobotTilt: (pitch: number, roll: number) => void;
  addTrailPoint: (pos: Vec3) => void;
  setTrailMaxLength: (length: number) => void;
  updateSensorData: (data: Partial<SensorData>) => void;
  setMotorSpeeds: (left: number, right: number) => void;

  setEditorCode: (code: string) => void;
  appendConsoleOutput: (line: string) => void;
  clearConsoleOutput: () => void;

  setActiveView: (view: "start" | "menu" | "simulator" | "editor") => void;
  setShowInstructions: (show: boolean) => void;
  setInstructionsContent: (content: string) => void;
  setSelectedRobot: (robot: RobotType) => void;
  setShowSensorRays: (show: boolean) => void;
  setShowColliders: (show: boolean) => void;
  setManualControl: (v: boolean) => void;

  setEditorLevel: (level: Level | null) => void;
  updateEditorLevel: (level: Partial<Level>) => void;
  setSelectedObjectId: (id: string | null) => void;
  updateEditorObject: (id: string, updates: Partial<LevelObject>) => void;
  addEditorObject: (obj: LevelObject) => void;
  removeEditorObject: (id: string) => void;
}

export const useGameStore = create<GameStore>((set) => ({
  // Initial state
  currentLevel: null,
  levels: [],
  isRunning: false,
  isPaused: false,
  isCompleted: false,
  robotPosition: { x: 0, y: 0.13, z: 0 },
  robotRotation: 0,
  robotPitch: 0,
  robotRoll: 0,
  robotTrail: [],
  sensorData: { distance: 0, encoder: 0, leftEncoder: 0, rightEncoder: 0, gyro: 0, sensorDistances: Array(8).fill(4.0), sensorRays: [] as SensorRay[], lineLeft: 0, lineRight: 0 },
  motorSpeeds: { left: 0, right: 0 },
  selectedRobot: "square" as RobotType,
  editorCode: `# EduScript — напишите код для робота\n\n# Пример: двигаться вперёд 2 секунды\nmotor(both, 0.5)\nwait(2)\nmotor(both, 0)\nprint("Готово!")\n`,
  consoleOutput: [],
  activeView: "start",
  showInstructions: false,
  instructionsContent: "",
  showSensorRays: false,
  showColliders: false,
  trailMaxLength: 500,
  lastResetTime: 0,
  manualControl: false,

  activeLevelEditor: null,
  selectedObjectId: null,

  // Actions
  setLevel: (level) => {
    logger.info("Store", `Level set: ${level.name}`, { id: level.id });
    set({
      currentLevel: level,
      robotPosition: level.robot.position,
      robotRotation: level.robot.rotation,
      robotPitch: 0,
      robotRoll: 0,
      robotTrail: [],
      isCompleted: false,
      consoleOutput: [],
    });
  },

  addLevel: (level) => set((state) => ({ levels: [...state.levels, level] })),
  setLevels: (levels) => set({ levels }),

  startSimulation: () => {
    logger.info("Store", "Simulation started");
    set({ isRunning: true, isPaused: false, isCompleted: false, consoleOutput: [] });
  },

  stopSimulation: () => {
    logger.info("Store", "Simulation stopped");
    set({ isRunning: false, isPaused: false });
  },

  pauseSimulation: () => {
    logger.info("Store", "Simulation paused");
    set({ isPaused: true });
  },

  resumeSimulation: () => {
    logger.info("Store", "Simulation resumed");
    set({ isPaused: false });
  },

  completeLevel: () => {
    logger.info("Store", "Level completed!");
    set({ isCompleted: true, isRunning: false });
  },

  resetSimulation: () => {
    const level = useGameStore.getState().currentLevel;
    logger.info("Store", "Simulation reset");
    set({
      isRunning: false,
      isPaused: false,
      isCompleted: false,
      robotPosition: level?.robot.position ?? { x: 0, y: 0.13, z: 0 },
      robotRotation: level?.robot.rotation ?? 0,
      robotPitch: 0,
      robotRoll: 0,
      robotTrail: [],
      lastResetTime: Date.now(),
      sensorData: { distance: 0, encoder: 0, leftEncoder: 0, rightEncoder: 0, gyro: 0, sensorDistances: Array(8).fill(4.0), sensorRays: [] as SensorRay[], lineLeft: 0, lineRight: 0 },
      motorSpeeds: { left: 0, right: 0 },
      consoleOutput: [],
    });
  },

  updateRobotPosition: (pos) => set({ robotPosition: pos }),
  updateRobotRotation: (rot) => set({ robotRotation: rot }),
  updateRobotTilt: (pitch, roll) => set({ robotPitch: pitch, robotRoll: roll }),
  addTrailPoint: (pos) => set((state) => {
    const newTrail = [...state.robotTrail, pos];
    if (newTrail.length > state.trailMaxLength) {
      return { robotTrail: newTrail.slice(newTrail.length - state.trailMaxLength) };
    }
    return { robotTrail: newTrail };
  }),
  setTrailMaxLength: (length) => set({ trailMaxLength: length }),
  updateSensorData: (data) =>
    set((state) => ({
      sensorData: {
        ...state.sensorData,
        ...data,
        // Ensure sensorDistances is always an array of 8 numbers
        sensorDistances: data.sensorDistances
          ? (Array.isArray(data.sensorDistances) && data.sensorDistances.length === 8
              ? data.sensorDistances
              : (state.sensorData.sensorDistances ?? Array(8).fill(4.0)))
          : state.sensorData.sensorDistances,
      },
    })),
  setMotorSpeeds: (left, right) => set({ motorSpeeds: { left, right } }),

  setEditorCode: (code) => set({ editorCode: code }),
  appendConsoleOutput: (line) =>
    set((state) => ({ consoleOutput: [...state.consoleOutput, line] })),
  clearConsoleOutput: () => set({ consoleOutput: [] }),

  setActiveView: (view) => {
    logger.info("Store", `View changed: ${view}`);
    set({ activeView: view });
  },
  setShowInstructions: (show) => set({ showInstructions: show }),
  setInstructionsContent: (content) => set({ instructionsContent: content }),
  setSelectedRobot: (robot) => {
    logger.info("Store", `Robot selected: ${robot}`);
    set({ selectedRobot: robot });
  },
  setShowSensorRays: (show) => set({ showSensorRays: show }),
  setShowColliders: (show) => set({ showColliders: show }),
  setManualControl: (v) => set({ manualControl: v }),

  setEditorLevel: (level) => set({ activeLevelEditor: level, selectedObjectId: null }),
  updateEditorLevel: (updates) => set((state) => ({
    activeLevelEditor: state.activeLevelEditor ? { ...state.activeLevelEditor, ...updates } : null
  })),
  setSelectedObjectId: (id) => set({ selectedObjectId: id }),
  updateEditorObject: (id, updates) => set((state) => {
    if (!state.activeLevelEditor) return {};
    const newObjects = state.activeLevelEditor.objects.map(obj => 
      obj.id === id ? { ...obj, ...updates } : obj
    );
    return { activeLevelEditor: { ...state.activeLevelEditor, objects: newObjects } };
  }),
  addEditorObject: (obj) => set((state) => {
    if (!state.activeLevelEditor) return {};
    return { activeLevelEditor: { ...state.activeLevelEditor, objects: [...state.activeLevelEditor.objects, obj] } };
  }),
  removeEditorObject: (id) => set((state) => {
    if (!state.activeLevelEditor) return {};
    const newObjects = state.activeLevelEditor.objects.filter(obj => obj.id !== id);
    return { activeLevelEditor: { ...state.activeLevelEditor, objects: newObjects }, selectedObjectId: null };
  }),
}));
