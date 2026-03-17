// ==========================================
// EduRoboSim — App Root Component
// ==========================================

import React from "react";
import { MainMenu, SimulatorView } from "./components";
import { useGameStore } from "./store/gameStore";
import "./App.css";

function App() {
  const { activeView } = useGameStore();

  switch (activeView) {
    case "menu":
      return <MainMenu />;
    case "simulator":
      return <SimulatorView />;
    default:
      return <MainMenu />;
  }
}

export default App;
