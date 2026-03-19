// ==========================================
// EduRoboSim — Shared Sensor Configuration
// ==========================================

/**
 * Distance from robot center to each ultrasonic sensor (meters)
 * Matches physical layout: sensors mounted on a ring around robot body
 */
export const SENSOR_RING_RADIUS = 0.28;

/**
 * Orientation angles of the 8 sensors in degrees.
 * 0 = forward (robot faces -Z direction)
 * Positive rotation is counterclockwise when viewed from above
 */
export const SENSOR_ANGLE_OFFSETS_DEG = [0, 45, 90, 135, 180, 225, 270, 315] as const;
