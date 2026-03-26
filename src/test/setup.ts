import "@testing-library/jest-dom";

// Mock WebGL context for React Three Fiber
class WebGLRenderingContext {}
globalThis.WebGLRenderingContext = WebGLRenderingContext as any;

// Mock ResizeObserver
globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Suppress console errors for cleaner test output in CI
const originalError = console.error;
console.error = (...args) => {
  if (
    typeof args[0] === "string" &&
    (args[0].includes("Warning: React") ||
      args[0].includes("React does not recognize"))
  ) {
    return;
  }
  originalError.call(console, ...args);
};
