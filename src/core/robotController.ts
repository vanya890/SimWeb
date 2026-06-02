// ==========================================
// EduRoboSim — Robot Controller
// Bridges interpreter commands to physics
// ==========================================

import type { RobotAPI, SensorData, Vec3 } from "../types";
import { logger } from "../utils/logger";
import { useGameStore } from "../store/gameStore";

export class RobotController implements RobotAPI {
  private motorSpeeds: { left: number; right: number } = { left: 0, right: 0 };
  private sensorData: SensorData = { distance: 0, encoder: 0, leftEncoder: 0, rightEncoder: 0, gyro: 0, sensorDistances: Array(8).fill(4.0), sensorRays: [], lineLeft: 0, lineRight: 0 };
  private running: boolean = true;
  private onMotorChange?: (left: number, right: number) => void;

  constructor() {
    logger.info("RobotController", "Controller initialized");
  }

  setMotorChangeCallback(cb: (left: number, right: number) => void): void {
    this.onMotorChange = cb;
  }

  setMotorSpeed(motor: string, speed: number): void {
    const clampedSpeed = Math.max(-1, Math.min(1, speed));

    const motorStr = String(motor).toLowerCase();
    switch (motorStr) {
      case "left":
        this.motorSpeeds.left = clampedSpeed;
        break;
      case "right":
        this.motorSpeeds.right = clampedSpeed;
        break;
      case "both":
        this.motorSpeeds.left = clampedSpeed;
        this.motorSpeeds.right = clampedSpeed;
        break;
      default:
        logger.warn("RobotController", `Unknown motor: ${motor}`);
        return;
    }

    logger.debug("RobotController", `Motor speeds`, { ...this.motorSpeeds });
    this.onMotorChange?.(this.motorSpeeds.left, this.motorSpeeds.right);
  }

  getSensor(sensor: string): number {
    // Read fresh data from the store (updated every frame by physics loop)
    const data = useGameStore.getState().sensorData;

    // Support numeric sensor IDs (0-7) matching CW order
    const numericId = Number(sensor);
    if (!isNaN(numericId) && Number.isInteger(numericId) && numericId >= 0 && numericId <= 7) {
      return data.sensorDistances?.[numericId] ?? 0;
    }

    const sensorStr = String(sensor).toLowerCase();
    switch (sensorStr) {
      case "distance":
        return data.distance;
      case "encoder":
        return data.encoder;
      case "left_encoder":
        return data.leftEncoder;
      case "right_encoder":
        return data.rightEncoder;
      case "gyro":
        return data.gyro;
      case "line":
      case "line_left":
        return data.lineLeft;
      case "line_right":
        return data.lineRight;
      // 8 sensor ring directions (mirrored names to match physics)
      case "front":
        return data.sensorDistances?.[0] ?? 0;
      case "front_left":
        return data.sensorDistances?.[1] ?? 0;
      case "left":
        return data.sensorDistances?.[2] ?? 0;
      case "back_left":
        return data.sensorDistances?.[3] ?? 0;
      case "back":
        return data.sensorDistances?.[4] ?? 0;
      case "back_right":
        return data.sensorDistances?.[5] ?? 0;
      case "right":
        return data.sensorDistances?.[6] ?? 0;
      case "front_right":
        return data.sensorDistances?.[7] ?? 0;
      default:
        logger.warn("RobotController", `Unknown sensor: ${sensor}`);
        return 0;
    }
  }

  async wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  isRunning(): boolean {
    return this.running;
  }

  stop(): void {
    this.running = false;
    this.motorSpeeds = { left: 0, right: 0 };
    this.onMotorChange?.(0, 0);
    logger.info("RobotController", "Robot stopped");
  }

  // Physics update hook — called from simulation loop
  updateSensorData(data: Partial<SensorData>): void {
    this.sensorData = { ...this.sensorData, ...data };
  }

  getMotorSpeeds(): { left: number; right: number } {
    return { ...this.motorSpeeds };
  }

  reset(position: Vec3): void {
    this.motorSpeeds = { left: 0, right: 0 };
    this.sensorData = { distance: 0, encoder: 0, leftEncoder: 0, rightEncoder: 0, gyro: 0, sensorDistances: Array(8).fill(4.0), sensorRays: [], lineLeft: 0, lineRight: 0 };
    this.running = true;
    logger.info("RobotController", "Robot reset", { position });
  }
}
