// ==========================================
// EduRoboSim — Interactive Map Editor Scene
// ==========================================

import React, { Suspense, useState, useEffect, useRef, useLayoutEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, TransformControls, Grid, Sky, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { useGameStore } from "../store/gameStore";
import { ObjectType, type LevelObject } from "../types";

function EditableObject({ obj, isSelected, onSelect, isDragging }: { 
  obj: LevelObject, 
  isSelected: boolean,
  onSelect: () => void,
  isDragging: boolean
}) {
  
  // Custom geometry for Ramp
  const rampGeometry = React.useMemo(() => {
    if (obj.type !== ObjectType.Ramp) return null;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(obj.size.width, 0);
    shape.lineTo(obj.size.width, obj.size.height);
    shape.closePath();
    const extrudeSettings = { depth: obj.size.depth, bevelEnabled: false };
    const geom = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    geom.center();
    return geom;
  }, [obj.type, obj.size.width, obj.size.height, obj.size.depth]);

  const renderMesh = () => {
    const commonProps = {
      onClick: (e: any) => {
        if (isDragging) return;
        e.stopPropagation();
        onSelect();
      },
      position: [obj.position.x, obj.position.y + (obj.type === ObjectType.Floor ? 0 : obj.size.height / 2), obj.position.z] as [number, number, number],
      rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z] as [number, number, number],
    };

    const material = (
      <meshStandardMaterial 
        color={obj.color || "#cccccc"} 
        emissive={isSelected ? "#333333" : "#000000"}
        emissiveIntensity={isSelected ? 1 : 0}
      />
    );

    if (obj.type === ObjectType.Ramp && rampGeometry) {
      return (
        <mesh {...commonProps} geometry={rampGeometry}>
          {material}
        </mesh>
      );
    }

    if (obj.type === ObjectType.Trigger) {
        return (
            <mesh {...commonProps}>
                <cylinderGeometry args={[obj.size.width / 2, obj.size.width / 2, 0.1, 32]} />
                <meshStandardMaterial color={obj.color || "#27ae60"} transparent opacity={0.5} />
            </mesh>
        );
    }

    return (
      <mesh {...commonProps}>
        <boxGeometry args={[obj.size.width, obj.size.height, obj.size.depth]} />
        {material}
      </mesh>
    );
  };

  return renderMesh();
}

export function EditorScene3D() {
  const { 
    activeLevelEditor, 
    selectedObjectId, 
    setSelectedObjectId,
    updateEditorObject,
    updateEditorLevel
  } = useGameStore();

  const gizmoAnchorRef = useRef<THREE.Group>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [mode, setMode] = useState<"translate" | "rotate" | "scale">("translate");

  // Keyboard shortcuts for transform modes
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key.toLowerCase()) {
        case "q": setMode("translate"); break;
        case "w": setMode("translate"); break;
        case "e": setMode("rotate"); break;
        case "r": setMode("scale"); break;
        case "escape": setSelectedObjectId(null); break;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setSelectedObjectId]);

  if (!activeLevelEditor) return null;

  const selectedObject = activeLevelEditor.objects.find(o => o.id === selectedObjectId);

  // Synchronize Gizmo Anchor with selected object position/rotation
  useLayoutEffect(() => {
    if (!gizmoAnchorRef.current) return;
    
    if (selectedObjectId === "robot_start") {
      const { position, rotation } = activeLevelEditor.robot;
      gizmoAnchorRef.current.position.set(position.x, 0.13, position.z);
      gizmoAnchorRef.current.rotation.set(0, rotation, 0);
      gizmoAnchorRef.current.scale.set(1, 1, 1);
      gizmoAnchorRef.current.updateMatrixWorld();
    } else if (selectedObjectId && selectedObject) {
      const { position, rotation, size, type } = selectedObject;
      const yOffset = type === ObjectType.Floor ? 0 : size.height / 2;
      gizmoAnchorRef.current.position.set(position.x, position.y + yOffset, position.z);
      gizmoAnchorRef.current.rotation.set(rotation.x, rotation.y, rotation.z);
      gizmoAnchorRef.current.scale.set(1, 1, 1);
      gizmoAnchorRef.current.updateMatrixWorld();
    }
  }, [selectedObjectId, selectedObject, activeLevelEditor.robot]);

  return (
    <Canvas 
      shadows 
      camera={{ position: [5, 5, 5], fov: 50 }}
    >
      <Suspense fallback={null}>
        <Sky sunPosition={[100, 20, 100]} />
        <ambientLight intensity={0.5} />
        <directionalLight position={[10, 10, 10]} intensity={1} castShadow />
        
        <Grid 
          infiniteGrid 
          fadeDistance={50} 
          fadeStrength={5} 
          cellSize={0.5} 
          sectionSize={1} 
          sectionColor="#30363d" 
          cellColor="#21262d" 
        />

        {activeLevelEditor.objects.map((obj) => (
          <EditableObject 
            key={obj.id} 
            obj={obj} 
            isSelected={obj.id === selectedObjectId}
            onSelect={() => setSelectedObjectId(obj.id)}
            isDragging={isDragging}
          />
        ))}

        {/* Start Position Marker */}
        <mesh 
            position={[activeLevelEditor.robot.position.x, 0.1, activeLevelEditor.robot.position.z]}
            rotation={[0, activeLevelEditor.robot.rotation, 0]}
            onClick={(e) => {
                if (isDragging) return;
                e.stopPropagation();
                setSelectedObjectId("robot_start");
            }}
        >
            <cylinderGeometry args={[0.3, 0.3, 0.2, 32]} />
            <meshStandardMaterial color={selectedObjectId === "robot_start" ? "#f1c40f" : "#8e44ad"} opacity={0.8} transparent />
            {/* Direction Indicator */}
            <mesh position={[0, 0.15, -0.3]}>
                <coneGeometry args={[0.05, 0.15, 8]} />
                <meshStandardMaterial color="#e74c3c" />
            </mesh>
        </mesh>

        {/* Gizmo Anchor (Always present for stable refs) */}
        <group ref={gizmoAnchorRef} visible={false}>
          <mesh visible={false}>
            <boxGeometry args={[0.01, 0.01, 0.01]} />
          </mesh>
        </group>
            
        {selectedObjectId && (
          <TransformControls 
            object={gizmoAnchorRef as any}
            mode={mode}
            onMouseDown={() => setIsDragging(true)}
            onMouseUp={() => {
                setIsDragging(false);
                if (!gizmoAnchorRef.current) return;
                
                const target = gizmoAnchorRef.current;
                
                // Determine what was transformed
                if (selectedObjectId === "robot_start") {
                    updateEditorLevel({ 
                        robot: { 
                            position: { x: target.position.x, y: 0.13, z: target.position.z },
                            rotation: target.rotation.y
                        }
                    });
                } else if (selectedObject) {
                    updateEditorObject(selectedObjectId, {
                        position: { 
                            x: target.position.x, 
                            y: target.position.y - (selectedObject.type === ObjectType.Floor ? 0 : selectedObject.size.height / 2), 
                            z: target.position.z 
                        },
                        rotation: { x: target.rotation.x, y: target.rotation.y, z: target.rotation.z },
                        size: { 
                            width: target.scale.x * selectedObject.size.width,
                            height: target.scale.y * selectedObject.size.height,
                            depth: target.scale.z * selectedObject.size.depth
                        }
                    });
                    // Reset local scale for next operation
                    target.scale.set(1, 1, 1);
                }
            }}
          />
        )}

        <OrbitControls makeDefault enabled={!selectedObjectId || true} />
        <ContactShadows opacity={0.4} scale={20} blur={2.4} far={10} />
      </Suspense>
    </Canvas>
  );
}
