// ==========================================
// EduRoboSim — Simulator View (Main gameplay)
// ==========================================

import React, { useCallback, useRef } from "react";
import { Scene3D } from "./Scene3D";
import { CodeEditor } from "./CodeEditor";
import { Console } from "./Console";
import { SensorPanel } from "./SensorPanel";
import { InstructionsViewer } from "./InstructionsViewer";
import { useGameStore } from "../store/gameStore";
import { Interpreter } from "../interpreter";
import { RobotController } from "../core/robotController";
import { logger } from "../utils/logger";

export function SimulatorView() {
  const {
    editorCode,
    isRunning,
    isCompleted,
    currentLevel,
    setActiveView,
    startSimulation,
    stopSimulation,
    resetSimulation,
    appendConsoleOutput,
    setShowInstructions,
    setInstructionsContent,
    clearConsoleOutput,
  } = useGameStore();

  const robotRef = useRef<RobotController | null>(null);
  const interpreterRef = useRef<Interpreter | null>(null);

  const handleRun = useCallback(async () => {
    if (!robotRef.current) {
      robotRef.current = new RobotController();
    }

    const robot = robotRef.current;
    robot.reset(currentLevel?.robot.position ?? { x: 0, y: 0.5, z: 0 });

    // Connect motor changes to store
    robot.setMotorChangeCallback((left, right) => {
      useGameStore.getState().setMotorSpeeds(left, right);
    });

    interpreterRef.current = new Interpreter(robot);
    clearConsoleOutput();
    startSimulation();

    appendConsoleOutput("▶ Запуск программы...");

    try {
      const result = await interpreterRef.current.run(editorCode);

      if (result.output.length > 0) {
        for (const line of result.output) {
          appendConsoleOutput(line);
        }
      }

      if (result.success) {
        appendConsoleOutput("✓ Программа завершена успешно");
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

  const handleReset = useCallback(() => {
    handleStop();
    resetSimulation();
  }, [handleStop, resetSimulation]);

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
    setShowInstructions(true);
  }, [currentLevel, setShowInstructions, setInstructionsContent]);

  return (
    <div style={styles.container}>
      {/* Top toolbar */}
      <div style={styles.toolbar}>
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
            ↺ Сброс
          </button>
        </div>
      </div>

      {/* Completion banner */}
      {isCompleted && (
        <div style={styles.completionBanner}>
          🎉 Уровень пройден!
        </div>
      )}

      {/* Main content */}
      <div style={styles.mainContent}>
        {/* Left panel: 3D scene */}
        <div style={styles.scenePanel}>
          <Scene3D />
        </div>

        {/* Right panel: Editor + Console + Sensors */}
        <div style={styles.rightPanel}>
          <div style={styles.editorSection}>
            <CodeEditor />
          </div>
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
    backgroundColor: "#0d1117",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  toolbar: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "8px 16px",
    backgroundColor: "#161b22",
    borderBottom: "1px solid #30363d",
  },
  toolbarBtn: {
    background: "none",
    border: "1px solid #30363d",
    color: "#8b949e",
    padding: "6px 12px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
  },
  levelName: {
    color: "#f1c40f",
    fontWeight: "bold",
    fontSize: "14px",
    flex: 1,
  },
  toolbarActions: {
    display: "flex",
    gap: "8px",
  },
  instructionBtn: {
    backgroundColor: "#21262d",
    border: "1px solid #30363d",
    color: "#e67e22",
    padding: "6px 14px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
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
  },
  stopBtn: {
    backgroundColor: "#da3633",
    border: "none",
    color: "#fff",
    padding: "6px 16px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
  },
  resetBtn: {
    backgroundColor: "#30363d",
    border: "none",
    color: "#8b949e",
    padding: "6px 16px",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "13px",
  },
  completionBanner: {
    backgroundColor: "#238636",
    color: "#fff",
    textAlign: "center" as const,
    padding: "10px",
    fontWeight: "bold",
    fontSize: "16px",
  },
  mainContent: {
    display: "flex",
    flex: 1,
    overflow: "hidden",
  },
  scenePanel: {
    flex: 2,
    minWidth: 0,
  },
  rightPanel: {
    flex: 1,
    minWidth: "350px",
    maxWidth: "500px",
    display: "flex",
    flexDirection: "column",
    borderLeft: "1px solid #30363d",
  },
  editorSection: {
    flex: 2,
    minHeight: 0,
  },
  consoleSection: {
    flex: 1,
    minHeight: "120px",
    borderTop: "1px solid #30363d",
  },
  sensorSection: {
    flex: "0 0 auto",
    maxHeight: "200px",
    borderTop: "1px solid #30363d",
  },
};
