// ==========================================
// EduRoboSim — App Root Component
// ==========================================

import { StartPage, MainMenu, SimulatorView, MapEditorView } from "./components";
import { useGameStore } from "./store/gameStore";
import "./App.css";

function App() {
  const { activeView } = useGameStore();

  switch (activeView) {
    case "start":
      return <StartPage />;
    case "menu":
      return <MainMenu />;
    case "simulator":
      return <SimulatorView />;
    case "editor":
      return <MapEditorView />;
    default:
      return <StartPage />;
  }
}

export default App;
