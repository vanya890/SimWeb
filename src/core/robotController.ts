// ==========================================
// EduRoboSim — Robot Controller
// Bridges interpreter commands to physics
// ==========================================

import type { RobotAPI, SensorData, Vec3 } from "../types";
import { logger } from "../utils/logger";

export interface RobotPhysicsBody {
  position: Vec3;
  rotation: number;
  velocity: Vec3;
  angularVelocity: number;
}

export class RobotController implements RobotAPI {
  private motorSpeeds: { left: number; right: number } = { left: 0, right: 0 };
  private sensorData: SensorData = { distance: 0, encoder: 0, gyro: 0 };
  private running: boolean = true;
  private onMotorChange?: (left: number, right: number) => void;
  private robotBody: RobotPhysicsBody | null = null;

  constructor() {
    logger.info("RobotController", "Controller initialized");
  }

  setMotorChangeCallback(cb: (left: number, right: number) => void): void {
    this.onMotorChange = cb;
  }

  setMotorSpeed(motor: string, speed: number): void {
    const clampedSpeed = Math.max(-1, Math.min(1, speed));

    switch (motor.toLowerCase()) {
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
    switch (sensor.toLowerCase()) {
      case "distance":
        return this.sensorData.distance;
      case "encoder":
        return this.sensorData.encoder;
      case "gyro":
        return this.sensorData.gyro;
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

  setRobotBody(body: RobotPhysicsBody): void {
    this.robotBody = body;
  }

  getMotorSpeeds(): { left: number; right: number } {
    return { ...this.motorSpeeds };
  }

  reset(position: Vec3): void {
    this.motorSpeeds = { left: 0, right: 0 };
    this.sensorData = { distance: 0, encoder: 0, gyro: 0 };
    this.running = true;
    this.robotBody = {
      position,
      rotation: 0,
      velocity: { x: 0, y: 0, z: 0 },
      angularVelocity: 0,
    };
    logger.info("RobotController", "Robot reset", { position });
  }
}
