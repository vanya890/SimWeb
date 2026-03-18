// ==========================================
// EduRoboSim — App Root Component
// ==========================================

import { StartPage, MainMenu, SimulatorView } from "./components";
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
    default:
      return <StartPage />;
  }
}

export default App;
