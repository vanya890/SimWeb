// ==========================================
// EduRoboSim — Instructions Viewer (Markdown)
// ==========================================

import React from "react";
import ReactMarkdown from "react-markdown";
import { useGameStore } from "../store/gameStore";

export function InstructionsViewer() {
  const { instructionsContent, setShowInstructions, showInstructions } = useGameStore();

  if (!showInstructions) return null;

  return (
    <div style={styles.overlay}>
      <div style={styles.container}>
        <div style={styles.header}>
          <h2 style={styles.title}>Инструкция</h2>
          <button
            style={styles.closeBtn}
            onClick={() => setShowInstructions(false)}
          >
            ✕
          </button>
        </div>
        <div style={styles.content}>
          {instructionsContent ? (
            <ReactMarkdown>{instructionsContent}</ReactMarkdown>
          ) : (
            <p style={styles.empty}>
              Инструкция для этого уровня не найдена.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
  },
  container: {
    backgroundColor: "#1e1e1e",
    border: "1px solid #444",
    borderRadius: "8px",
    width: "80%",
    maxWidth: "800px",
    maxHeight: "80vh",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "12px 20px",
    borderBottom: "1px solid #333",
  },
  title: {
    margin: 0,
    color: "#e67e22",
    fontSize: "18px",
  },
  closeBtn: {
    background: "none",
    border: "none",
    color: "#888",
    fontSize: "20px",
    cursor: "pointer",
    padding: "4px 8px",
  },
  content: {
    flex: 1,
    overflowY: "auto",
    padding: "20px",
    color: "#d4d4d4",
    lineHeight: "1.6",
  },
  empty: {
    color: "#666",
    fontStyle: "italic",
  },
};
