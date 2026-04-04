// ==========================================
// EduRoboSim — Editor Side Panel (Inspector & Tools)
// ==========================================

import React, { useState } from "react";
import { useGameStore } from "../store/gameStore";
import { ObjectType, type LevelObject } from "../types";

export function EditorSidebar() {
  const { 
    activeLevelEditor, 
    selectedObjectId, 
    setSelectedObjectId,
    updateEditorObject,
    updateEditorLevel,
    addEditorObject,
    removeEditorObject
  } = useGameStore();

  const [activeTab, setActiveTab] = useState<"objects" | "properties" | "instructions">("objects");

  if (!activeLevelEditor) return null;

  const selectedObject = activeLevelEditor.objects.find(o => o.id === selectedObjectId);

  const handleAddObject = (type: ObjectType) => {
    const newId = `${type}_${Date.now()}`;
    const newObj: LevelObject = {
      id: newId,
      type: type,
      position: { x: 0, y: type === ObjectType.Floor ? 0 : 0.5, z: 0 },
      size: type === ObjectType.Wall ? { width: 1, height: 1, depth: 0.2 } :
             type === ObjectType.Ramp ? { width: 1, height: 0.5, depth: 1 } :
             type === ObjectType.Trigger ? { width: 0.5, height: 0.1, depth: 0.5 } :
             type === ObjectType.Floor ? { width: 5, height: 0.1, depth: 5 } :
             { width: 1, height: 1, depth: 1 },
      rotation: { x: 0, y: 0, z: 0 },
      color: type === ObjectType.Wall ? "#2c3e50" :
             type === ObjectType.Ramp ? "#e67e22" :
             type === ObjectType.Trigger ? "#27ae60" :
             type === ObjectType.Floor ? "#34495e" :
             "#95a5a6",
      triggerAction: type === ObjectType.Trigger ? "complete" : undefined
    };
    addEditorObject(newObj);
    setSelectedObjectId(newId);
    setActiveTab("properties");
  };

  const renderObjectsTab = () => (
    <div style={styles.tabContent}>
      <h3 style={styles.sectionTitle}>Добавить объекты</h3>
      <div style={styles.objectGrid}>
        <button style={styles.addBtn} onClick={() => handleAddObject(ObjectType.Wall)}>🧱 Стена</button>
        <button style={styles.addBtn} onClick={() => handleAddObject(ObjectType.Floor)}>🟦 Пол</button>
        <button style={styles.addBtn} onClick={() => handleAddObject(ObjectType.Ramp)}>📐 Рампа</button>
        <button style={styles.addBtn} onClick={() => handleAddObject(ObjectType.Trigger)}>🏁 Финиш/Триггер</button>
      </div>

      <h3 style={styles.sectionTitle}>Объекты на карте ({activeLevelEditor.objects.length})</h3>
      <div style={styles.objectList}>
        <div 
          style={{ ...styles.objectListItem, ...(selectedObjectId === "robot_start" ? styles.activeListItem : {}) }}
          onClick={() => setSelectedObjectId("robot_start")}
        >
          🤖 Старт робота
        </div>
        {activeLevelEditor.objects.map(obj => (
          <div 
            key={obj.id} 
            style={{ ...styles.objectListItem, ...(selectedObjectId === obj.id ? styles.activeListItem : {}) }}
            onClick={() => setSelectedObjectId(obj.id)}
          >
            {obj.type === ObjectType.Wall ? "🧱" : obj.type === ObjectType.Ramp ? "📐" : "🟦"} {obj.id}
          </div>
        ))}
      </div>
    </div>
  );

  const renderPropertiesTab = () => (
    <div style={styles.tabContent}>
      {selectedObjectId === "robot_start" ? (
        <>
          <h3 style={styles.sectionTitle}>Начальная позиция</h3>
          <div style={styles.propRow}>
            <span>X:</span>
            <input type="number" step="0.1" value={activeLevelEditor.robot.position.x} 
              onChange={(e) => updateEditorLevel({ robot: { ...activeLevelEditor.robot, position: { ...activeLevelEditor.robot.position, x: parseFloat(e.target.value) } } })} />
          </div>
          <div style={styles.propRow}>
            <span>Z:</span>
            <input type="number" step="0.1" value={activeLevelEditor.robot.position.z} 
              onChange={(e) => updateEditorLevel({ robot: { ...activeLevelEditor.robot, position: { ...activeLevelEditor.robot.position, z: parseFloat(e.target.value) } } })} />
          </div>
          <div style={styles.propRow}>
            <span>Угол (°):</span>
            <input type="number" step="15" value={(activeLevelEditor.robot.rotation * 180 / Math.PI).toFixed(0)} 
              onChange={(e) => updateEditorLevel({ robot: { ...activeLevelEditor.robot, rotation: (parseFloat(e.target.value) * Math.PI / 180) } })} />
          </div>
        </>
      ) : selectedObject ? (
        <>
          <h3 style={styles.sectionTitle}>Свойства: {selectedObject.type}</h3>
          <div style={styles.propRow}>
            <span>ID:</span>
            <input value={selectedObject.id} disabled />
          </div>
          
          <h4 style={styles.subTitle}>Позиция</h4>
          <div style={styles.propGrid}>
            <input type="number" step="0.1" value={selectedObject.position.x} onChange={(e) => updateEditorObject(selectedObject.id, { position: { ...selectedObject.position, x: parseFloat(e.target.value) } })} />
            <input type="number" step="0.1" value={selectedObject.position.y} onChange={(e) => updateEditorObject(selectedObject.id, { position: { ...selectedObject.position, y: parseFloat(e.target.value) } })} />
            <input type="number" step="0.1" value={selectedObject.position.z} onChange={(e) => updateEditorObject(selectedObject.id, { position: { ...selectedObject.position, z: parseFloat(e.target.value) } })} />
          </div>

          <h4 style={styles.subTitle}>Размер</h4>
          <div style={styles.propGrid}>
            <input type="number" step="0.1" value={selectedObject.size.width} onChange={(e) => updateEditorObject(selectedObject.id, { size: { ...selectedObject.size, width: parseFloat(e.target.value) } })} />
            <input type="number" step="0.1" value={selectedObject.size.height} onChange={(e) => updateEditorObject(selectedObject.id, { size: { ...selectedObject.size, height: parseFloat(e.target.value) } })} />
            <input type="number" step="0.1" value={selectedObject.size.depth} onChange={(e) => updateEditorObject(selectedObject.id, { size: { ...selectedObject.size, depth: parseFloat(e.target.value) } })} />
          </div>

          <h4 style={styles.subTitle}>Вращение (рад)</h4>
          <div style={styles.propGrid}>
            <input type="number" step="0.1" value={selectedObject.rotation.y} onChange={(e) => updateEditorObject(selectedObject.id, { rotation: { ...selectedObject.rotation, y: parseFloat(e.target.value) } })} />
          </div>

          <h4 style={styles.subTitle}>Цвет (HEX)</h4>
          <input type="color" value={selectedObject.color} onChange={(e) => updateEditorObject(selectedObject.id, { color: e.target.value })} style={styles.colorPicker} />

          <button style={styles.deleteBtn} onClick={() => {
              if (window.confirm("Удалить объект?")) removeEditorObject(selectedObject.id);
          }}>🗑 Удалить</button>
        </>
      ) : (
        <div style={styles.noSelection}>Выберите объект для редактирования</div>
      )}
    </div>
  );

  const renderInstructionsTab = () => (
      <div style={styles.tabContent}>
          <h3 style={styles.sectionTitle}>Описание и инструкция</h3>
          <div style={styles.propRowVertical}>
              <span>Описание (кратко):</span>
              <textarea 
                style={styles.textarea} 
                value={activeLevelEditor.description}
                onChange={(e) => updateEditorLevel({ description: e.target.value })}
              />
          </div>
          <div style={styles.propRowVertical}>
              <span>Инструкция (Markdown):</span>
              <textarea 
                style={{ ...styles.textarea, height: "300px" }} 
                placeholder="Напишите, что нужно сделать на этом уровне..."
                value={activeLevelEditor.instructionMarkdown || ""}
                onChange={(e) => updateEditorLevel({ instructionMarkdown: e.target.value })}
              />
          </div>
      </div>
  );

  return (
    <div style={styles.sidebar}>
      <div style={styles.tabs}>
        <button style={{ ...styles.tabBtn, ...(activeTab === "objects" ? styles.activeTab : {}) }} onClick={() => setActiveTab("objects")}>Объекты</button>
        <button style={{ ...styles.tabBtn, ...(activeTab === "properties" ? styles.activeTab : {}) }} onClick={() => setActiveTab("properties")}>Свойства</button>
        <button style={{ ...styles.tabBtn, ...(activeTab === "instructions" ? styles.activeTab : {}) }} onClick={() => setActiveTab("instructions")}>Инфо</button>
      </div>
      <div style={styles.content}>
        {activeTab === "objects" && renderObjectsTab()}
        {activeTab === "properties" && renderPropertiesTab()}
        {activeTab === "instructions" && renderInstructionsTab()}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    width: "300px",
    height: "100%",
    backgroundColor: "#161b22",
    borderLeft: "1px solid #30363d",
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
  },
  tabs: {
    display: "flex",
    backgroundColor: "#0d1117",
    padding: "2px",
  },
  tabBtn: {
    flex: 1,
    padding: "10px",
    backgroundColor: "transparent",
    border: "none",
    color: "#8b949e",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "bold",
  },
  activeTab: {
    backgroundColor: "#161b22",
    color: "#f1c40f",
    borderRadius: "4px 4px 0 0",
  },
  content: {
    flex: 1,
    overflowY: "auto",
    padding: "15px",
  },
  tabContent: {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
  },
  sectionTitle: {
    fontSize: "14px",
    color: "#f1c40f",
    marginBottom: "10px",
    borderBottom: "1px solid #30363d",
    paddingBottom: "5px",
  },
  subTitle: {
      fontSize: "11px",
      textTransform: "uppercase",
      color: "#8b949e",
      marginTop: "10px",
      marginBottom: "5px",
  },
  objectGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "8px",
    marginBottom: "20px",
  },
  addBtn: {
    padding: "8px",
    backgroundColor: "#21262d",
    border: "1px solid #30363d",
    borderRadius: "6px",
    color: "#c9d1d9",
    cursor: "pointer",
    fontSize: "12px",
    textAlign: "left" as const,
  },
  objectList: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  objectListItem: {
      padding: "8px",
      fontSize: "12px",
      backgroundColor: "#21262d",
      borderRadius: "4px",
      cursor: "pointer",
      color: "#8b949e",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
  },
  activeListItem: {
      backgroundColor: "#1a1a2e",
      borderColor: "#f1c40f",
      color: "#f1c40f",
      borderWidth: "1px",
      borderStyle: "solid",
  },
  propRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    fontSize: "12px",
    gap: "10px",
  },
  propRowVertical: {
      display: "flex",
      flexDirection: "column",
      gap: "5px",
      fontSize: "12px",
  },
  propGrid: {
      display: "grid",
      gridTemplateColumns: "1fr 1fr 1fr",
      gap: "5px",
  },
  colorPicker: {
      width: "100%",
      height: "30px",
      border: "none",
      padding: 0,
      cursor: "pointer",
      backgroundColor: "transparent",
  },
  textarea: {
      width: "100%",
      backgroundColor: "#0d1117",
      border: "1px solid #30363d",
      color: "#e6edf3",
      borderRadius: "6px",
      padding: "8px",
      fontSize: "12px",
      resize: "vertical",
  },
  deleteBtn: {
      marginTop: "20px",
      padding: "10px",
      backgroundColor: "rgba(231, 76, 60, 0.1)",
      color: "#e74c3c",
      border: "1px solid rgba(231, 76, 60, 0.2)",
      borderRadius: "6px",
      cursor: "pointer",
      fontWeight: "bold",
  },
  noSelection: {
      textAlign: "center" as const,
      color: "#8b949e",
      padding: "20px",
      fontSize: "13px",
      fontStyle: "italic",
  }
};
