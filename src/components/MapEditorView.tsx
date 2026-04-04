// ==========================================
// EduRoboSim — Map Editor View
// ==========================================

import React, { useState } from "react";
import { useGameStore } from "../store/gameStore";
import { EditorScene3D } from "./EditorScene3D";
import { EditorSidebar } from "./EditorSidebar";
import * as yaml from "js-yaml";

export function MapEditorView() {
  const { 
    activeLevelEditor, 
    setActiveView, 
    updateEditorLevel,
  } = useGameStore();

  const [showYamlModal, setShowYamlModal] = useState(false);
  const [yamlContent, setYamlContent] = useState("");

  if (!activeLevelEditor) {
    return (
      <div style={styles.errorContainer}>
        <h2>Ошибка: Редактор не инициализирован</h2>
        <button onClick={() => setActiveView("menu")}>Вернуться в меню</button>
      </div>
    );
  }

  const handleExportYaml = () => {
    // Generate clean YAML for the level
    const data = {
      description: activeLevelEditor.description,
      instructionMarkdown: activeLevelEditor.instructionMarkdown,
      robot: activeLevelEditor.robot,
      winCondition: activeLevelEditor.winCondition,
      constraints: activeLevelEditor.constraints,
      objects: activeLevelEditor.objects.map(obj => ({
          id: obj.id,
          type: obj.type,
          position: obj.position,
          size: obj.size,
          rotation: obj.rotation,
          color: obj.color,
          triggerAction: obj.triggerAction
      }))
    };
    
    const content = yaml.dump(data, { indent: 2, lineWidth: -1 });
    setYamlContent(content);
    setShowYamlModal(true);
  };

  const handleDownloadYaml = () => {
    const blob = new Blob([yamlContent], { type: "text/yaml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeLevelEditor.id}.yaml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <button style={styles.backBtn} onClick={() => setActiveView("menu")}>
            ◀ Меню
          </button>
          <input 
            style={styles.levelNameInput}
            value={activeLevelEditor.name}
            onChange={(e) => updateEditorLevel({ name: e.target.value })}
            placeholder="Название уровня"
          />
        </div>
        <div style={styles.headerRight}>
          <button style={styles.exportBtn} onClick={handleExportYaml}>
            💾 Экспорт YAML
          </button>
        </div>
      </header>

      <div style={styles.main}>
        <div style={styles.sceneContainer}>
          <EditorScene3D />
          <div style={styles.sceneOverlay}>
              Кликните по объекту для выбора. Используйте Q/W/E/R для переключения инструментов.
          </div>
        </div>
        <EditorSidebar />
      </div>

      {showYamlModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal}>
            <div style={styles.modalHeader}>
              <h3>Готовый YAML код уровня</h3>
              <button onClick={() => setShowYamlModal(false)}>✕</button>
            </div>
            <pre style={styles.yamlPre}>{yamlContent}</pre>
            <div style={styles.modalActions}>
              <button style={styles.copyBtn} onClick={() => {
                navigator.clipboard.writeText(yamlContent);
                alert("Скопировано в буфер обмена!");
              }}>Скопировать</button>
              <button style={styles.downloadBtn} onClick={handleDownloadYaml}>Скачать .yaml файл</button>
            </div>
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
    height: "100vh",
    width: "100vw",
    backgroundColor: "#0d1117",
    color: "#e6edf3",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    overflow: "hidden",
  },
  header: {
    height: "60px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "0 20px",
    backgroundColor: "#161b22",
    borderBottom: "1px solid #30363d",
    flexShrink: 0,
  },
  headerLeft: {
      display: "flex",
      alignItems: "center",
      gap: "20px",
  },
  backBtn: {
      backgroundColor: "transparent",
      color: "#8b949e",
      border: "1px solid #30363d",
      padding: "6px 12px",
      borderRadius: "6px",
      cursor: "pointer",
  },
  levelNameInput: {
      backgroundColor: "transparent",
      border: "none",
      borderBottom: "1px solid #30363d",
      color: "#f1c40f",
      fontSize: "18px",
      fontWeight: "bold",
      outline: "none",
      width: "300px",
  },
  exportBtn: {
      backgroundColor: "#238636",
      color: "#fff",
      border: "none",
      padding: "8px 16px",
      borderRadius: "6px",
      fontWeight: "bold",
      cursor: "pointer",
  },
  main: {
    display: "flex",
    flex: 1,
    minHeight: 0,
    overflow: "hidden",
  },
  sceneContainer: {
    flex: 1,
    position: "relative",
    backgroundColor: "#000",
  },
  sceneOverlay: {
      position: "absolute",
      bottom: "20px",
      left: "20px",
      backgroundColor: "rgba(0,0,0,0.6)",
      padding: "8px 12px",
      borderRadius: "4px",
      fontSize: "12px",
      color: "#8b949e",
      pointerEvents: "none",
  },
  errorContainer: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    height: "100vh",
    width: "100vw",
  },
  modalOverlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.8)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  modal: {
    backgroundColor: "#161b22",
    width: "80%",
    maxWidth: "800px",
    height: "80%",
    borderRadius: "12px",
    border: "1px solid #30363d",
    display: "flex",
    flexDirection: "column",
    padding: "20px",
  },
  modalHeader: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: "20px",
  },
  yamlPre: {
    flex: 1,
    backgroundColor: "#0d1117",
    padding: "15px",
    borderRadius: "8px",
    border: "1px solid #30363d",
    color: "#7ee787",
    overflow: "auto",
    fontSize: "13px",
    lineHeight: "1.5",
    fontFamily: "'Fira Code', monospace",
  },
  modalActions: {
      display: "flex",
      gap: "10px",
      marginTop: "20px",
      justifyContent: "flex-end",
  },
  copyBtn: {
      backgroundColor: "#21262d",
      color: "#c9d1d9",
      border: "1px solid #30363d",
      padding: "8px 16px",
      borderRadius: "6px",
      cursor: "pointer",
  },
  downloadBtn: {
      backgroundColor: "#238636",
      color: "#fff",
      border: "none",
      padding: "8px 16px",
      borderRadius: "6px",
      cursor: "pointer",
  },
};
