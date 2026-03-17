// ==========================================
// EduRoboSim — Sensor Panel Component
// ==========================================

import React from "react";
import { useGameStore } from "../store/gameStore";

export function SensorPanel() {
  const { sensorData, motorSpeeds, isRunning } = useGameStore();

  return (
    <div style={styles.container}>
      <div style={styles.title}>Датчики</div>

      <div style={styles.row}>
        <span style={styles.label}>Дальномер:</span>
        <span style={styles.value}>{sensorData.distance.toFixed(2)} м</span>
      </div>

      <div style={styles.row}>
        <span style={styles.label}>Энкодер:</span>
        <span style={styles.value}>{sensorData.encoder.toFixed(2)} рад</span>
      </div>

      <div style={styles.row}>
        <span style={styles.label}>Гироскоп:</span>
        <span style={styles.value}>{sensorData.gyro.toFixed(1)}°</span>
      </div>

      <div style={styles.separator} />

      <div style={styles.title}>Моторы</div>

      <div style={styles.row}>
        <span style={styles.label}>Левый:</span>
        <div style={styles.motorBar}>
          <div
            style={{
              ...styles.motorFill,
              width: `${Math.abs(motorSpeeds.left) * 100}%`,
              backgroundColor: motorSpeeds.left >= 0 ? "#27ae60" : "#e74c3c",
            }}
          />
        </div>
        <span style={styles.value}>{motorSpeeds.left.toFixed(2)}</span>
      </div>

      <div style={styles.row}>
        <span style={styles.label}>Правый:</span>
        <div style={styles.motorBar}>
          <div
            style={{
              ...styles.motorFill,
              width: `${Math.abs(motorSpeeds.right) * 100}%`,
              backgroundColor: motorSpeeds.right >= 0 ? "#27ae60" : "#e74c3c",
            }}
          />
        </div>
        <span style={styles.value}>{motorSpeeds.right.toFixed(2)}</span>
      </div>

      <div style={styles.separator} />

      <div style={styles.row}>
        <span style={styles.label}>Статус:</span>
        <span
          style={{
            ...styles.value,
            color: isRunning ? "#27ae60" : "#e74c3c",
          }}
        >
          {isRunning ? "▶ Работает" : "⏹ Остановлен"}
        </span>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: "12px",
    backgroundColor: "#1e1e1e",
    color: "#d4d4d4",
    fontFamily: "'Consolas', monospace",
    fontSize: "13px",
    border: "1px solid #333",
    height: "100%",
  },
  title: {
    fontWeight: "bold",
    color: "#e67e22",
    marginBottom: "8px",
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "1px",
  },
  row: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    marginBottom: "6px",
  },
  label: {
    minWidth: "80px",
    color: "#888",
  },
  value: {
    fontWeight: "bold",
    color: "#4fc3f7",
  },
  separator: {
    height: "1px",
    backgroundColor: "#333",
    margin: "10px 0",
  },
  motorBar: {
    flex: 1,
    height: "8px",
    backgroundColor: "#333",
    borderRadius: "4px",
    overflow: "hidden",
  },
  motorFill: {
    height: "100%",
    borderRadius: "4px",
    transition: "width 0.1s, background-color 0.1s",
  },
};
