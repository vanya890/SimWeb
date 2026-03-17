// ==========================================
// EduRoboSim — Main Menu Component
// ==========================================

import React, { useEffect, useState } from "react";
import { useGameStore } from "../store/gameStore";
import { parseLevelYaml } from "../core/levelLoader";
import { logger } from "../utils/logger";

// Built-in levels (loaded from assets)
const LEVEL_FILES = [
  "level_01_basics",
  "level_02_sensors",
  "level_03_maze",
];

export function MainMenu() {
  const { setLevel, setActiveView, setLevels, levels } = useGameStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadLevels();
  }, []);

  async function loadLevels() {
    setLoading(true);
    const loaded: typeof levels = [];

    for (const name of LEVEL_FILES) {
      try {
        const response = await fetch(`/levels/${name}.yaml`);
        if (response.ok) {
          const content = await response.text();
          const level = parseLevelYaml(content);
          if (level) loaded.push(level);
        }
      } catch {
        logger.warn("MainMenu", `Failed to load level: ${name}`);
      }
    }

    // If no levels loaded from files, use fallback
    if (loaded.length === 0) {
      loaded.push(createFallbackLevel());
    }

    setLevels(loaded);
    setLoading(false);
    logger.info("MainMenu", `Loaded ${loaded.length} levels`);
  }

  function handleSelectLevel(level: typeof levels[0]) {
    setLevel(level);
    setActiveView("simulator");
  }

  function handleOpenEditor() {
    setActiveView("simulator");
  }

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h1 style={styles.title}>EduRoboSim</h1>
        <p style={styles.subtitle}>
          Образовательный 3D-симулятор робототехники
        </p>
      </div>

      <div style={styles.content}>
        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Уровни</h2>
          {loading ? (
            <div style={styles.loading}>Загрузка уровней...</div>
          ) : (
            <div style={styles.levelGrid}>
              {levels.map((level) => (
                <button
                  key={level.id}
                  style={styles.levelCard}
                  onClick={() => handleSelectLevel(level)}
                >
                  <div style={styles.levelName}>{level.name}</div>
                  <div style={styles.levelDesc}>{level.description}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Действия</h2>
          <div style={styles.buttonRow}>
            <button style={styles.actionBtn} onClick={handleOpenEditor}>
              Открыть симулятор
            </button>
          </div>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>О проекте</h2>
          <p style={styles.aboutText}>
            EduRoboSim — это специализированное ПО для обучения основам
            робототехники. Программируйте виртуального робота на языке
            EduScript, решайте задачи и изучайте физику движения.
          </p>
          <div style={styles.techStack}>
            <span style={styles.techBadge}>Tauri</span>
            <span style={styles.techBadge}>React</span>
            <span style={styles.techBadge}>Three.js</span>
            <span style={styles.techBadge}>Cannon-es</span>
            <span style={styles.techBadge}>Monaco</span>
            <span style={styles.techBadge}>Zustand</span>
          </div>
        </div>
      </div>

      <div style={styles.footer}>
        <span>ВКР 2025-2026 | Кузык Иван, группа 221-327</span>
      </div>
    </div>
  );
}

function createFallbackLevel() {
  return {
    id: "demo",
    name: "Демо-уровень",
    description: "Простой уровень для знакомства с симулятором",
    robot: {
      position: { x: 0, y: 0.5, z: 0 },
      rotation: 0,
    },
    objects: [
      {
        id: "floor",
        type: "floor" as const,
        position: { x: 0, y: 0, z: 0 },
        size: { width: 20, height: 0.1, depth: 20 },
        rotation: { x: 0, y: 0, z: 0 },
        color: "#808080",
      },
      {
        id: "wall1",
        type: "wall" as const,
        position: { x: -10, y: 0, z: 0 },
        size: { width: 0.5, height: 2, depth: 20 },
        rotation: { x: 0, y: 0, z: 0 },
        color: "#2c3e50",
      },
      {
        id: "wall2",
        type: "wall" as const,
        position: { x: 10, y: 0, z: 0 },
        size: { width: 0.5, height: 2, depth: 20 },
        rotation: { x: 0, y: 0, z: 0 },
        color: "#2c3e50",
      },
      {
        id: "wall3",
        type: "wall" as const,
        position: { x: 0, y: 0, z: -10 },
        size: { width: 20, height: 2, depth: 0.5 },
        rotation: { x: 0, y: 0, z: 0 },
        color: "#2c3e50",
      },
      {
        id: "wall4",
        type: "wall" as const,
        position: { x: 0, y: 0, z: 10 },
        size: { width: 20, height: 2, depth: 0.5 },
        rotation: { x: 0, y: 0, z: 0 },
        color: "#2c3e50",
      },
      {
        id: "trigger1",
        type: "trigger" as const,
        position: { x: 5, y: 0.1, z: 5 },
        size: { width: 1.5, height: 0.1, depth: 1.5 },
        rotation: { x: 0, y: 0, z: 0 },
        color: "#27ae60",
        triggerAction: "complete",
      },
    ],
    winCondition: {
      type: "reach_trigger" as const,
      triggerId: "trigger1",
    },
  };
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: "100vh",
    backgroundColor: "#0d1117",
    color: "#e6edf3",
    display: "flex",
    flexDirection: "column",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  header: {
    textAlign: "center" as const,
    padding: "60px 20px 40px",
    background: "linear-gradient(180deg, #161b22 0%, #0d1117 100%)",
  },
  title: {
    fontSize: "48px",
    margin: "0 0 8px",
    background: "linear-gradient(135deg, #f1c40f, #e67e22)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  subtitle: {
    fontSize: "18px",
    color: "#8b949e",
    margin: 0,
  },
  content: {
    flex: 1,
    maxWidth: "1000px",
    margin: "0 auto",
    padding: "20px",
    width: "100%",
  },
  section: {
    marginBottom: "40px",
  },
  sectionTitle: {
    fontSize: "20px",
    color: "#e67e22",
    borderBottom: "1px solid #333",
    paddingBottom: "8px",
    marginBottom: "16px",
  },
  loading: {
    color: "#8b949e",
    fontStyle: "italic",
  },
  levelGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
    gap: "16px",
  },
  levelCard: {
    backgroundColor: "#161b22",
    border: "1px solid #30363d",
    borderRadius: "8px",
    padding: "20px",
    cursor: "pointer",
    textAlign: "left" as const,
    color: "#e6edf3",
    transition: "border-color 0.2s, transform 0.1s",
  },
  levelName: {
    fontSize: "16px",
    fontWeight: "bold",
    marginBottom: "4px",
    color: "#f1c40f",
  },
  levelDesc: {
    fontSize: "13px",
    color: "#8b949e",
  },
  buttonRow: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap" as const,
  },
  actionBtn: {
    backgroundColor: "#e67e22",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    padding: "10px 24px",
    fontSize: "14px",
    fontWeight: "bold",
    cursor: "pointer",
  },
  aboutText: {
    color: "#8b949e",
    lineHeight: "1.6",
  },
  techStack: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap" as const,
    marginTop: "12px",
  },
  techBadge: {
    backgroundColor: "#21262d",
    color: "#8b949e",
    padding: "4px 10px",
    borderRadius: "12px",
    fontSize: "12px",
  },
  footer: {
    textAlign: "center" as const,
    padding: "16px",
    color: "#484f58",
    fontSize: "13px",
    borderTop: "1px solid #21262d",
  },
};
