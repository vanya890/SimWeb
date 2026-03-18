// ==========================================
// EduRoboSim — Console Output Component
// ==========================================

import React, { useRef, useEffect } from "react";
import { useGameStore } from "../store/gameStore";

export function Console() {
  const { consoleOutput, clearConsoleOutput } = useGameStore();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [consoleOutput.length]);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <span style={styles.title}>Консоль</span>
        <button style={styles.clearBtn} onClick={clearConsoleOutput}>
          Очистить
        </button>
      </div>
      <div style={styles.output}>
        {consoleOutput.length === 0 ? (
          <div style={styles.placeholder}>
            Вывод программы появится здесь...
          </div>
        ) : (
          consoleOutput.map((line, i) => (
            <div key={i} style={styles.line}>
              <span style={styles.lineNumber}>{i + 1}</span>
              <span>{line}</span>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    backgroundColor: "#1e1e1e",
    color: "#d4d4d4",
    fontFamily: "'Consolas', 'Monaco', monospace",
    fontSize: "13px",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "4px 8px",
    backgroundColor: "#252526",
    borderBottom: "1px solid #333",
    flexShrink: 0,
  },
  title: {
    fontWeight: "bold",
    color: "#cccccc",
    fontSize: "12px",
  },
  clearBtn: {
    background: "none",
    border: "1px solid #555",
    color: "#888",
    fontSize: "11px",
    padding: "2px 8px",
    cursor: "pointer",
    borderRadius: "3px",
  },
  output: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    padding: "4px 8px",
  },
  placeholder: {
    color: "#555",
    fontStyle: "italic",
  },
  line: {
    display: "flex",
    gap: "8px",
    lineHeight: "1.6",
  },
  lineNumber: {
    color: "#555",
    minWidth: "24px",
    textAlign: "right",
    userSelect: "none",
  },
};
