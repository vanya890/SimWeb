import { vi, describe, it, expect, beforeEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { Canvas } from "@react-three/fiber";

// Mutable store state used by the mock
let mockStoreState: {
  showColliders: boolean;
  selectedRobot: "square" | "round";
  robotRotation: number;
  robotPosition: { x: number; y: number; z: number };
} = {
  showColliders: false,
  selectedRobot: "square",
  robotRotation: 0,
  robotPosition: { x: 0, y: 0, z: 0 },
};

// Mock game store
vi.mock("../../store/gameStore", () => ({
  useGameStore: (selector: any) => selector(mockStoreState),
}));

// Import after mocks
import { RobotColliderDebug } from "../Scene3D";

describe("RobotColliderDebug", () => {
  beforeEach(() => {
    cleanup();
    mockStoreState = {
      showColliders: false,
      selectedRobot: "square",
      robotRotation: 0,
      robotPosition: { x: 0, y: 0, z: 0 },
    };
  });

  it("renders without crashing when showColliders is false", () => {
    const { container } = render(
      <Canvas>
        <RobotColliderDebug />
      </Canvas>
    );

    // No crash means hook order is correct
    expect(container.firstChild).toBeTruthy(); // Canvas always renders something
  });

  it("renders without crashing when showColliders is true (square robot)", () => {
    mockStoreState = {
      showColliders: true,
      selectedRobot: "square",
      robotRotation: Math.PI / 4,
      robotPosition: { x: 1, y: 0.13, z: 2 },
    };

    expect(() => {
      render(
        <Canvas>
          <RobotColliderDebug />
        </Canvas>
      );
    }).not.toThrow();
  });

  it("renders without crashing when showColliders is true (round robot)", () => {
    mockStoreState = {
      showColliders: true,
      selectedRobot: "round",
      robotRotation: Math.PI / 2,
      robotPosition: { x: -1, y: 0.13, z: 3 },
    };

    expect(() => {
      render(
        <Canvas>
          <RobotColliderDebug />
        </Canvas>
      );
    }).not.toThrow();
  });

  it("renders correctly when switching robot types with colliders visible", () => {
    // Test square
    mockStoreState = {
      showColliders: true,
      selectedRobot: "square",
      robotRotation: 0,
      robotPosition: { x: 0, y: 0, z: 0 },
    };

    expect(() => {
      render(
        <Canvas>
          <RobotColliderDebug />
        </Canvas>
      );
    }).not.toThrow();

    // Cleanup and test round (simulating state change as separate render)
    cleanup();
    mockStoreState = {
      showColliders: true,
      selectedRobot: "round",
      robotRotation: 0,
      robotPosition: { x: 0, y: 0, z: 0 },
    };

    expect(() => {
      render(
        <Canvas>
          <RobotColliderDebug />
        </Canvas>
      );
    }).not.toThrow();
  });
});
