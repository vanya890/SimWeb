// ==========================================
// EduRoboSim — Start Page (Landing Screen)
// ==========================================

import { useGameStore } from "../store/gameStore";

export function StartPage() {
  const setActiveView = useGameStore((s) => s.setActiveView);

  return (
    <div style={styles.container}>
      <div style={styles.content}>
        <h1 style={styles.title}>EduRoboSim</h1>
        <p style={styles.subtitle}>
          Образовательный 3D-симулятор робототехники
        </p>

        <button
          style={styles.startBtn}
          onClick={() => setActiveView("menu")}
        >
          Старт
        </button>

        <div style={styles.techStack}>
          <span style={styles.techBadge}>Tauri</span>
          <span style={styles.techBadge}>React</span>
          <span style={styles.techBadge}>Three.js</span>
          <span style={styles.techBadge}>Monaco</span>
        </div>
      </div>

      <div style={styles.footer}>
        <span>ВКР 2025-2026 | Кузык Иван, группа 221-327</span>
      </div>
    </div>
  );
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
  content: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "16px",
  },
  title: {
    fontSize: "64px",
    margin: 0,
    background: "linear-gradient(135deg, #f1c40f, #e67e22)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    fontWeight: "bold",
  },
  subtitle: {
    fontSize: "20px",
    color: "#8b949e",
    margin: "0 0 32px",
  },
  startBtn: {
    backgroundColor: "#238636",
    color: "#fff",
    border: "none",
    borderRadius: "8px",
    padding: "16px 64px",
    fontSize: "20px",
    fontWeight: "bold",
    cursor: "pointer",
    transition: "transform 0.1s, filter 0.1s",
  },
  techStack: {
    display: "flex",
    gap: "8px",
    marginTop: "40px",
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
