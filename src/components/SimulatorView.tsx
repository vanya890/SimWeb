// ==========================================
// EduRoboSim — Simulator View (Main gameplay)
// ==========================================

import React, { useCallback, useRef, useEffect, useState } from "react";
import { Scene3D } from "./Scene3D";
import { CodeEditor } from "./CodeEditor";
import { Console } from "./Console";
import { SensorPanel } from "./SensorPanel";
import { InstructionsViewer } from "./InstructionsViewer";
import { type LevelConstraints } from "../types";
import { useGameStore } from "../store/gameStore";
import { Interpreter } from "../interpreter";
import { RobotController } from "../core/robotController";
import { logger } from "../utils/logger";

const RulesPanel = ({ constraints }: { constraints?: LevelConstraints }) => {
  if (!constraints || (!constraints.allowedCommands && !constraints.forbiddenCommands)) return null;

  return (
    <div style={styles.rulesContainer}>
      <h4 style={styles.rulesTitle}>📝 Правила урока</h4>
      {constraints.forbiddenCommands && constraints.forbiddenCommands.length > 0 && (
        <div style={styles.ruleItem}>
          <span style={styles.ruleLabel}>Запрещено:</span>
          <div style={styles.badgeContainer}>
            {constraints.forbiddenCommands.map(cmd => (
              <code key={cmd} style={styles.forbiddenBadge}>{cmd}()</code>
            ))}
          </div>
        </div>
      )}
      {constraints.allowedCommands && constraints.allowedCommands.length > 0 && (
        <div style={styles.ruleItem}>
          <span style={styles.ruleLabel}>Доступно:</span>
          <div style={styles.badgeContainer}>
            {constraints.allowedCommands.map(cmd => (
              <code key={cmd} style={styles.allowedBadge}>{cmd}()</code>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export function SimulatorView() {
  const {
    editorCode,
    isRunning,
    isCompleted,
    currentLevel,
    showSensorRays,
    showColliders,
    manualControl,
    setActiveView,
    startSimulation,
    stopSimulation,
    resetSimulation,
    appendConsoleOutput,
    setShowInstructions,
    setInstructionsContent,
    clearConsoleOutput,
    setShowSensorRays,
    setShowColliders,
    setManualControl,
    trailMaxLength,
    setTrailMaxLength,
    lastResetTime,
  } = useGameStore();

  const [showInstructions, setShowInstructionsInternal] = useState(false);
  const robotRef = useRef<RobotController | null>(null);
  const interpreterRef = useRef<Interpreter | null>(null);

  // WASD manual control
  useEffect(() => {
    if (!manualControl) return;

    const keys = new Set<string>();
    const SPEED = 0.5;
    const TURN = 0.3;

    function computeMotors() {
      let left = 0;
      let right = 0;
      if (keys.has("KeyW")) { left += SPEED; right += SPEED; }
      if (keys.has("KeyS")) { left -= SPEED; right -= SPEED; }
      if (keys.has("KeyA")) { left -= TURN; right += TURN; }
      if (keys.has("KeyD")) { left += TURN; right -= TURN; }
      return { left: Math.max(-1, Math.min(1, left)), right: Math.max(-1, Math.min(1, right)) };
    }

    function onKeyDown(e: KeyboardEvent) {
      switch (e.code) {
        case "KeyW":
        case "KeyA":
        case "KeyS":
        case "KeyD":
          e.preventDefault();
          keys.add(e.code);
          const mDown = computeMotors();
          useGameStore.getState().setMotorSpeeds(mDown.left, mDown.right);
          break;
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      switch (e.code) {
        case "KeyW":
        case "KeyA":
        case "KeyS":
        case "KeyD":
          e.preventDefault();
          keys.delete(e.code);
          const mUp = computeMotors();
          useGameStore.getState().setMotorSpeeds(mUp.left, mUp.right);
          break;
      }
    }

    function onBlur() {
      keys.clear();
      useGameStore.getState().setMotorSpeeds(0, 0);
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      keys.clear();
      useGameStore.getState().setMotorSpeeds(0, 0);
    };
  }, [manualControl]);

  const handleRun = useCallback(async () => {
    robotRef.current = new RobotController();

    const robot = robotRef.current;
    robot.reset(currentLevel?.robot.position ?? { x: 0, y: 0.13, z: 0 });

    robot.setMotorChangeCallback((left, right) => {
      useGameStore.getState().setMotorSpeeds(left, right);
    });

    interpreterRef.current = new Interpreter(robot, {
      onOutput: (line) => appendConsoleOutput(line),
    });
    clearConsoleOutput();
    startSimulation();

    appendConsoleOutput("▶ Запуск программы...");

    try {
      const result = await interpreterRef.current.run(editorCode, currentLevel?.constraints);

      if (result.success) {
        appendConsoleOutput("✓ Программа завершена успешно");
      } else if (result.stoppedByUser) {
        appendConsoleOutput("⏹ Программа остановлена пользователем");
      } else {
        appendConsoleOutput(`✗ Ошибка: ${result.error}`);
        if (result.errorLine) {
          appendConsoleOutput(`  Строка: ${result.errorLine}`);
        }
      }
    } catch (err: unknown) {
      appendConsoleOutput(`✗ Критическая ошибка: ${err instanceof Error ? err.message : String(err)}`);
    }

    stopSimulation();
    robot.setMotorSpeed("both", 0);
    useGameStore.getState().setMotorSpeeds(0, 0);
  }, [editorCode, currentLevel, startSimulation, stopSimulation, appendConsoleOutput, clearConsoleOutput]);

  const handleStop = useCallback(() => {
    if (interpreterRef.current) {
      interpreterRef.current.stop();
    }
    if (robotRef.current) {
      robotRef.current.stop();
    }
    stopSimulation();
    useGameStore.getState().setMotorSpeeds(0, 0);
    appendConsoleOutput("⏹ Программа остановлена");
  }, [stopSimulation, appendConsoleOutput]);

  // Stop simulation when level is completed
  useEffect(() => {
    if (isCompleted && isRunning) {
      handleStop();
    }
  }, [isCompleted, isRunning, handleStop]);

  // Stop simulation on unmount or level change
  useEffect(() => {
    return () => {
      handleStop();
    };
  }, [currentLevel?.id, handleStop]);

  const handleReset = useCallback(() => {
    handleStop();
    resetSimulation();
  }, [handleStop, resetSimulation]);

  const handleManualToggle = useCallback((checked: boolean) => {
    if (checked) {
      if (interpreterRef.current) {
        interpreterRef.current.stop();
      }
      stopSimulation();
    }
    setManualControl(checked);
    useGameStore.getState().setMotorSpeeds(0, 0);
  }, [stopSimulation, setManualControl]);

  const handleShowInstructions = useCallback(async () => {
    if (currentLevel?.instructionFile) {
      try {
        const response = await fetch(`/instructions/${currentLevel.instructionFile}`);
        if (response.ok) {
          const content = await response.text();
          setInstructionsContent(content);
        }
      } catch {
        logger.warn("SimulatorView", "Failed to load instructions");
      }
    }
    setShowInstructionsInternal(true);
    setShowInstructions(true);
  }, [currentLevel, setShowInstructions, setInstructionsContent]);

  return (
    <div style={styles.container}>
      {/* Top toolbar */}
      <header style={styles.toolbar}>
        <button
          style={styles.toolbarBtn}
          onClick={() => setActiveView("menu")}
        >
          ◀ Меню
        </button>
        <span style={styles.levelName}>
          {currentLevel?.name ?? "Без уровня"}
        </span>
        <div style={styles.toolbarActions}>
          <button
            style={styles.instructionBtn}
            onClick={handleShowInstructions}
          >
            📘 Инструкция
          </button>
          <label style={styles.rayToggle}>
            <input
              type="checkbox"
              checked={showSensorRays}
              onChange={(e) => setShowSensorRays(e.target.checked)}
              style={styles.rayCheckbox}
            />
            Лучи
          </label>
          <label style={styles.rayToggle}>
            <input
              type="checkbox"
              checked={showColliders}
              onChange={(e) => setShowColliders(e.target.checked)}
              style={styles.rayCheckbox}
            />
            Коллайдеры
          </label>
          <label style={{ ...styles.rayToggle, borderColor: manualControl ? "#27ae60" : undefined }}>
            <input
              type="checkbox"
              checked={manualControl}
              onChange={(e) => handleManualToggle(e.target.checked)}
              style={styles.rayCheckbox}
            />
            WASD
          </label>
          <div style={styles.trailControl}>
            <span style={styles.trailLabel}>След:</span>
            <input
              type="range"
              min="0"
              max="2000"
              step="50"
              value={trailMaxLength}
              onChange={(e) => setTrailMaxLength(parseInt(e.target.value))}
              style={styles.trailSlider}
              title={`Длина следа: ${trailMaxLength} точек`}
            />
          </div>
          <button
            style={{ ...styles.runBtn, opacity: isRunning ? 0.5 : 1 }}
            onClick={handleRun}
            disabled={isRunning}
          >
            ▶ Запуск
          </button>
          <button
            style={styles.stopBtn}
            onClick={handleStop}
            disabled={!isRunning}
          >
            ⏹ Стоп
          </button>
          <button style={styles.resetBtn} onClick={handleReset}>
            ↺ Рестарт
          </button>
        </div>
      </header>

      {/* Completion banner */}
      {isCompleted && (
        <div style={styles.completionBanner}>
          🎉 Уровень пройден!
        </div>
      )}

      {/* Main content area */}
      <div style={styles.mainContent}>
        {/* Left: 3D scene */}
        <div style={styles.scenePanel}>
          <Scene3D key={`${currentLevel?.id}-${lastResetTime}`} />
        </div>

        {/* Right: Editor + Console + Sensors — vertical stack */}
        <div style={styles.rightPanel}>
          <div style={styles.editorSection}>
            <CodeEditor />
          </div>
          <RulesPanel constraints={currentLevel?.constraints} />
          <div style={styles.consoleSection}>
            <Console />
          </div>
          <div style={styles.sensorSection}>
            <SensorPanel />
          </div>
        </div>
      </div>

      <InstructionsViewer />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    width: "100vw",
    overflow: "hidden",
    backgroundColor: "#0d1117",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    boxSizing: "border-box",
  },
  toolbar: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "8px 16px",
    backgroundColor: "#161b22",
    borderBottom: "1px solid #30363d",
    flexShrink: 0,
    overflow: "hidden",
  },
  toolbarBtn: {
    background: "none",
    border: "1px solid #30363d",
    color: "#8b949e",
    padding: "6px 12px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
    flexShrink: 0,
  },
  levelName: {
    color: "#f1c40f",
    fontWeight: "bold",
    fontSize: "14px",
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  toolbarActions: {
    display: "flex",
    gap: "8px",
    flexShrink: 0,
  },
  instructionBtn: {
    backgroundColor: "#21262d",
    border: "1px solid #30363d",
    color: "#8b949e",
    padding: "6px 12px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
    flexShrink: 0,
  },
  rayToggle: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    color: "#8b949e",
    fontSize: "13px",
    cursor: "pointer",
    padding: "4px 8px",
    border: "1px solid #30363d",
    borderRadius: "4px",
    backgroundColor: "#21262d",
    flexShrink: 0,
  },
  rayCheckbox: {
    cursor: "pointer",
    accentColor: "#27ae60",
  },
  runBtn: {
    backgroundColor: "#238636",
    border: "none",
    color: "#fff",
    padding: "6px 16px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: "bold",
    flexShrink: 0,
  },
  stopBtn: {
    backgroundColor: "#da3633",
    border: "none",
    color: "#fff",
    padding: "6px 16px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
    flexShrink: 0,
  },
  resetBtn: {
    backgroundColor: "#e67e22",
    border: "none",
    color: "#fff",
    padding: "6px 16px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: "bold",
    flexShrink: 0,
  },
  completionBanner: {
    backgroundColor: "#238636",
    color: "#fff",
    textAlign: "center" as const,
    padding: "10px",
    fontWeight: "bold",
    fontSize: "16px",
    flexShrink: 0,
  },
  mainContent: {
    display: "flex",
    flex: 1,
    minHeight: 0,
    overflow: "hidden",
  },
  scenePanel: {
    flex: 2,
    minWidth: 0,
    minHeight: 0,
    overflow: "hidden",
  },
  rightPanel: {
    flex: 1,
    minWidth: 0,
    maxWidth: "500px",
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    borderLeft: "1px solid #30363d",
    overflow: "hidden",
  },
  editorSection: {
    flex: 2,
    minHeight: 0,
    overflow: "hidden",
  },
  consoleSection: {
    flex: 1,
    minHeight: 0,
    borderTop: "1px solid #30363d",
    overflow: "hidden",
  },
  sensorSection: {
    flex: "0 1 auto",
    minHeight: 0,
    maxHeight: "180px",
    borderTop: "1px solid #30363d",
    overflow: "hidden",
  },
  trailControl: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "0 8px",
    borderLeft: "1px solid #30363d",
    borderRight: "1px solid #30363d",
    marginLeft: "8px",
    marginRight: "8px",
    flexShrink: 0,
  },
  trailLabel: {
    color: "#8b949e",
    fontSize: "12px",
    whiteSpace: "nowrap",
  },
  trailSlider: {
    width: "80px",
    cursor: "pointer",
    accentColor: "#2ecc71",
  },
  rulesContainer: {
    backgroundColor: "#161b22",
    borderBottom: "1px solid #30363d",
    padding: "10px 16px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
  rulesTitle: {
    margin: 0,
    fontSize: "13px",
    color: "#f1c40f",
    fontWeight: "bold",
  },
  ruleItem: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "12px",
    flexWrap: "wrap",
  },
  ruleLabel: {
    color: "#8b949e",
    fontWeight: "500",
  },
  badgeContainer: {
    display: "flex",
    gap: "6px",
    flexWrap: "wrap",
  },
  forbiddenBadge: {
    backgroundColor: "rgba(231, 76, 60, 0.1)",
    color: "#e74c3c",
    padding: "2px 6px",
    borderRadius: "3px",
    border: "1px solid rgba(231, 76, 60, 0.2)",
    fontFamily: "'Fira Code', monospace",
  },
  allowedBadge: {
    backgroundColor: "rgba(39, 174, 96, 0.1)",
    color: "#2ecc71",
    padding: "2px 6px",
    borderRadius: "3px",
    border: "1px solid rgba(39, 174, 96, 0.2)",
    fontFamily: "'Fira Code', monospace",
  },
};
