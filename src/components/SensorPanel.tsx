// ==========================================
// EduRoboSim — Sensor Panel Component
// ==========================================

import React, { useState } from "react";
import { useGameStore } from "../store/gameStore";
import { SENSOR_LABELS } from "../types";

function getSensorColor(dist: number): string {
  if (dist < 1.0) return "#ff4444";
  if (dist < 2.0) return "#ffcc00";
  return "#4fc3f7";
}

export function SensorPanel() {
  const { sensorData, motorSpeeds, isRunning } = useGameStore();
  const [expanded, setExpanded] = useState(false);

  const distances = sensorData.sensorDistances ?? Array(8).fill(4.0);

  return (
    <div style={styles.container}>
      {/* Expand button + motors always visible */}
      <div style={styles.row}>
        <button
          style={styles.expandBtn}
          onClick={() => setExpanded(!expanded)}
        >
          Датчики {expanded ? "▲" : "▼"}
        </button>

        {/* Motor row */}
        <span style={styles.sectionLabel}>Моторы</span>
        <div style={styles.motorGroup}>
          <span style={styles.motorLabel}>left</span>
          <div style={styles.motorBar}>
            <div
              style={{
                ...styles.motorFill,
                width: `${Math.abs(motorSpeeds.left) * 100}%`,
                backgroundColor: motorSpeeds.left >= 0 ? "#27ae60" : "#e74c3c",
              }}
            />
          </div>
          <span style={styles.motorVal}>{motorSpeeds.left.toFixed(2)}</span>
        </div>
        <div style={styles.motorGroup}>
          <span style={styles.motorLabel}>right</span>
          <div style={styles.motorBar}>
            <div
              style={{
                ...styles.motorFill,
                width: `${Math.abs(motorSpeeds.right) * 100}%`,
                backgroundColor: motorSpeeds.right >= 0 ? "#27ae60" : "#e74c3c",
              }}
            />
          </div>
          <span style={styles.motorVal}>{motorSpeeds.right.toFixed(2)}</span>
        </div>
        <span
          style={{
            ...styles.statusBadge,
            backgroundColor: isRunning ? "#1a472a" : "#4a1a1a",
            color: isRunning ? "#27ae60" : "#e74c3c",
          }}
        >
          {isRunning ? "▶ Работает" : "⏹ Остановлен"}
        </span>
      </div>

      {/* Expanded sensor data */}
      {expanded && (
        <div style={styles.expandedSection}>
          {/* Encoders & gyro */}
          <div style={styles.infoRow}>
            <span style={styles.sensorVal}>left_encoder: {sensorData.leftEncoder.toFixed(2)} об</span>
            <span style={styles.sensorVal}>right_encoder: {sensorData.rightEncoder.toFixed(2)} об</span>
            <span style={styles.sensorVal}>gyro: {sensorData.gyro.toFixed(1)}°</span>
            <span style={{ ...styles.sensorVal, color: sensorData.lineLeft < 0.5 ? "#f1c40f" : "#ffffff" }}>
              line_left: {sensorData.lineLeft.toFixed(2)}
            </span>
            <span style={{ ...styles.sensorVal, color: sensorData.lineRight < 0.5 ? "#f1c40f" : "#ffffff" }}>
              line_right: {sensorData.lineRight.toFixed(2)}
            </span>
          </div>

          {/* 8 distance sensors */}
          <div style={styles.sensorGrid}>
            {distances.map((dist, i) => (
              <span key={i} style={{ ...styles.sensorItem, color: getSensorColor(dist) }}>
                {SENSOR_LABELS[i]}: {dist.toFixed(2)}м
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "8px 12px",
    backgroundColor: "#1e1e1e",
    color: "#d4d4d4",
    fontFamily: "'Consolas', monospace",
    fontSize: "12px",
    overflow: "hidden",
  },
  row: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "nowrap",
    overflow: "hidden",
  },
  expandBtn: {
    background: "none",
    border: "none",
    color: "#e67e22",
    cursor: "pointer",
    fontSize: "11px",
    fontWeight: "bold",
    textTransform: "uppercase" as const,
    letterSpacing: "0.5px",
    padding: "2px 4px",
    flexShrink: 0,
  },
  sectionLabel: {
    fontWeight: "bold",
    color: "#e67e22",
    fontSize: "11px",
    textTransform: "uppercase" as const,
    letterSpacing: "0.5px",
    flexShrink: 0,
  },
  expandedSection: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  infoRow: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap",
  },
  sensorVal: {
    color: "#4fc3f7",
    flexShrink: 0,
  },
  sensorGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: "4px",
    padding: "4px 0",
  },
  sensorItem: {
    fontSize: "11px",
    textAlign: "center" as const,
    padding: "2px 4px",
    backgroundColor: "#252526",
    borderRadius: "3px",
  },
  motorGroup: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    flexShrink: 0,
  },
  motorLabel: {
    color: "#888",
    minWidth: "12px",
    flexShrink: 0,
  },
  motorBar: {
    width: "48px",
    height: "6px",
    backgroundColor: "#333",
    borderRadius: "3px",
    overflow: "hidden",
    flexShrink: 0,
  },
  motorFill: {
    height: "100%",
    borderRadius: "3px",
    transition: "width 0.1s, background-color 0.1s",
  },
  motorVal: {
    color: "#4fc3f7",
    fontWeight: "bold",
    minWidth: "32px",
    textAlign: "right" as const,
    flexShrink: 0,
  },
  statusBadge: {
    padding: "2px 8px",
    borderRadius: "4px",
    fontSize: "11px",
    fontWeight: "bold",
    flexShrink: 0,
    marginLeft: "auto",
  },
};
