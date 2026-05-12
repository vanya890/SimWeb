// ==========================================
// EduRoboSim — Level Select (Menu)
// ==========================================

import { useEffect, useState } from "react";
import { useGameStore } from "../store/gameStore";
import { parseLevelYaml } from "../core/levelLoader";
import { logger } from "../utils/logger";
import { ObjectType } from "../types";
import type { Level, LevelObject } from "../types";

// Built-in levels (loaded from assets)
const LEVEL_FILES = [
  "level_01_basics",
  "level_04_odometry_distance",
  "level_05_odometry_rotation",
  "level_02_sensors",
  "level_03_maze",
  "level_06_pid_stop",
  "level_07_wall_follow",
  "level_test_sensor",
];

export function MainMenu() {
  const { setLevel, addLevel, setActiveView, setLevels, levels, selectedRobot, setSelectedRobot } = useGameStore();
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

  const handleOpenEditor = () => {
    const blankLevel: Level = {
      id: `custom_${Date.now()}`,
      name: "Новый уровень",
      description: "Описание вашего уровня",
      robot: { position: { x: 0, y: 0.13, z: 0 }, rotation: 0 },
      objects: [
        {
          id: "floor_1",
          type: ObjectType.Floor,
          position: { x: 0, y: 0, z: 0 },
          size: { width: 10, height: 0.1, depth: 10 },
          rotation: { x: 0, y: 0, z: 0 },
          color: "#34495e"
        }
      ],
      winCondition: { type: "reach_trigger", triggerId: "finish" }
    };
    useGameStore.getState().setEditorLevel(blankLevel);
    setActiveView("editor");
  };
  
  const handleImportYaml = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const level = parseLevelYaml(content);
      if (level) {
        addLevel(level);
        logger.info("MainMenu", `Imported level: ${level.name}`);
      } else {
        alert("Ошибка при разборе YAML файла");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <button
          style={styles.backBtn}
          onClick={() => setActiveView("start")}
        >
          ◀ Назад
        </button>
        <h1 style={styles.title}>Выбор уровня</h1>
      </div>

      <div style={styles.content}>
        {/* Robot selection */}
        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Выбор робота</h2>
          <div style={styles.robotGrid}>
            <button
              style={{
                ...styles.robotCard,
                borderColor: selectedRobot === "square" ? "#f1c40f" : "#30363d",
                backgroundColor: selectedRobot === "square" ? "#1a1a2e" : "#161b22",
              }}
              onClick={() => setSelectedRobot("square")}
            >
              <div style={styles.robotPreview}>
                <div style={styles.squareRobotIcon} />
              </div>
              <div style={styles.robotName}>Квадратный</div>
              <div style={styles.robotInfo}>4 колеса, устойчивый</div>
            </button>

            <button
              style={{
                ...styles.robotCard,
                borderColor: selectedRobot === "round" ? "#f1c40f" : "#30363d",
                backgroundColor: selectedRobot === "round" ? "#1a1a2e" : "#161b22",
              }}
              onClick={() => setSelectedRobot("round")}
            >
              <div style={styles.robotPreview}>
                <div style={styles.roundRobotIcon} />
              </div>
              <div style={styles.robotName}>Круглый</div>
              <div style={styles.robotInfo}>2 колеса, маневренный</div>
            </button>
          </div>

          <div style={styles.editorNav}>
            <button style={styles.editorBtn} onClick={handleOpenEditor}>
              🌍 Редактор карт
            </button>
          </div>
          
          <div style={{ ...styles.editorNav, marginTop: "16px" }}>
            <label style={styles.importBtn}>
              📥 Загрузить уровень (YAML)
              <input 
                type="file" 
                accept=".yaml,.yml" 
                onChange={handleImportYaml} 
                style={{ display: "none" }} 
              />
            </label>
          </div>
        </div>

        {/* Level selection */}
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
      </div>

      <div style={styles.footer}>
        <span>ВКР 2025-2026 | Кузык Иван, группа 221-327</span>
      </div>
    </div>
  );
}

function createFallbackLevel(): Level {
  const objects: LevelObject[] = [
    {
      id: "floor",
      type: ObjectType.Floor,
      position: { x: 0, y: 0, z: 0 },
      size: { width: 20, height: 0.1, depth: 20 },
      rotation: { x: 0, y: 0, z: 0 },
      color: "#808080",
    },
    {
      id: "wall1",
      type: ObjectType.Wall,
      position: { x: -10, y: 0, z: 0 },
      size: { width: 0.5, height: 2, depth: 20 },
      rotation: { x: 0, y: 0, z: 0 },
      color: "#2c3e50",
    },
    {
      id: "wall2",
      type: ObjectType.Wall,
      position: { x: 10, y: 0, z: 0 },
      size: { width: 0.5, height: 2, depth: 20 },
      rotation: { x: 0, y: 0, z: 0 },
      color: "#2c3e50",
    },
    {
      id: "wall3",
      type: ObjectType.Wall,
      position: { x: 0, y: 0, z: -10 },
      size: { width: 20, height: 2, depth: 0.5 },
      rotation: { x: 0, y: 0, z: 0 },
      color: "#2c3e50",
    },
    {
      id: "wall4",
      type: ObjectType.Wall,
      position: { x: 0, y: 0, z: 10 },
      size: { width: 20, height: 2, depth: 0.5 },
      rotation: { x: 0, y: 0, z: 0 },
      color: "#2c3e50",
    },
    {
      id: "trigger1",
      type: ObjectType.Trigger,
      position: { x: 5, y: 0.1, z: 5 },
      size: { width: 1.5, height: 0.1, depth: 1.5 },
      rotation: { x: 0, y: 0, z: 0 },
      color: "#27ae60",
      triggerAction: "complete",
    },
  ];

  return {
    id: "demo",
    name: "Демо-уровень",
    description: "Простой уровень для знакомства с симулятором",
    robot: {
      position: { x: 0, y: 0.17, z: 0 },
      rotation: 0,
    },
    objects,
    winCondition: {
      type: "reach_trigger" as const,
      triggerId: "trigger1",
    },
  };
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    height: "100vh",
    backgroundColor: "#0d1117",
    color: "#e6edf3",
    display: "flex",
    flexDirection: "column",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: "16px 24px",
    borderBottom: "1px solid #30363d",
    backgroundColor: "#161b22",
    flexShrink: 0,
  },
  backBtn: {
    background: "none",
    border: "1px solid #30363d",
    color: "#8b949e",
    padding: "6px 12px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
    flexShrink: 0,
  },
  title: {
    fontSize: "20px",
    margin: 0,
    color: "#f1c40f",
    fontWeight: "bold",
  },
  content: {
    flex: 1,
    maxWidth: "1000px",
    margin: "0 auto",
    padding: "24px",
    width: "100%",
    overflowY: "auto",
  },
  section: {
    marginBottom: "32px",
  },
  sectionTitle: {
    fontSize: "18px",
    color: "#e67e22",
    borderBottom: "1px solid #333",
    paddingBottom: "8px",
    marginBottom: "16px",
    margin: "0 0 16px",
  },
  robotGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: "16px",
    maxWidth: "500px",
  },
  robotCard: {
    border: "2px solid #30363d",
    borderRadius: "8px",
    padding: "16px",
    cursor: "pointer",
    textAlign: "center" as const,
    color: "#e6edf3",
    transition: "border-color 0.2s, background-color 0.2s",
  },
  robotPreview: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    height: "60px",
    marginBottom: "12px",
  },
  squareRobotIcon: {
    width: "48px",
    height: "36px",
    backgroundColor: "#f1c40f",
    borderRadius: "4px",
    boxShadow: "0 2px 0 #d4a00a",
  },
  roundRobotIcon: {
    width: "40px",
    height: "40px",
    backgroundColor: "#3498db",
    borderRadius: "50%",
    boxShadow: "0 2px 0 #2980b9",
  },
  robotName: {
    fontSize: "15px",
    fontWeight: "bold",
    color: "#f1c40f",
    marginBottom: "4px",
  },
  robotInfo: {
    fontSize: "12px",
    color: "#8b949e",
  },
  loading: {
    color: "#8b949e",
    fontStyle: "italic",
    textAlign: "center" as const,
    padding: "40px",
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
  footer: {
    textAlign: "center" as const,
    padding: "16px",
    color: "#484f58",
    fontSize: "13px",
    borderTop: "1px solid #21262d",
    flexShrink: 0,
  },
  editorNav: {
    marginTop: "30px",
    width: "100%",
  },
  editorBtn: {
    width: "100%",
    padding: "16px",
    backgroundColor: "#161b22",
    border: "1px solid #30363d",
    borderRadius: "12px",
    color: "#f1c40f",
    fontSize: "18px",
    fontWeight: "bold",
    cursor: "pointer",
    transition: "all 0.2s",
  },
  importBtn: {
    display: "block",
    width: "100%",
    padding: "16px",
    backgroundColor: "#161b22",
    border: "1px solid #30363d",
    borderRadius: "12px",
    color: "#2ecc71",
    fontSize: "18px",
    fontWeight: "bold",
    cursor: "pointer",
    transition: "all 0.2s",
    textAlign: "center",
    boxSizing: "border-box",
  },
};
