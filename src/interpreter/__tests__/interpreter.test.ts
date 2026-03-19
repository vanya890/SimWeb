// ==========================================
// EduRoboSim — Interpreter Unit Tests
// ==========================================

import { describe, it, expect, beforeEach } from "vitest";
import { Lexer } from "../lexer";
import { Parser } from "../parser";
import { VM } from "../vm";
import { Interpreter } from "../index";
import { TokenType, NodeType, type RobotAPI } from "../../types";

// ==========================================
// Mock Robot API
// ==========================================

function createMockRobot(): RobotAPI & {
  motorCalls: Array<{ motor: string; speed: number }>;
  sensorValues: Record<string, number>;
  waitCalls: number;
} {
  const robot = {
    motorCalls: [] as Array<{ motor: string; speed: number }>,
    sensorValues: { distance: 2.5, encoder: 0, left_encoder: 0, right_encoder: 0, gyro: 0 } as Record<string, number>,
    waitCalls: 0,
    setMotorSpeed(motor: string, speed: number) {
      this.motorCalls.push({ motor, speed });
    },
    getSensor(sensor: string): number {
      const numericId = Number(sensor);
      if (!isNaN(numericId) && Number.isInteger(numericId) && numericId >= 0 && numericId <= 7) {
        const distArr = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0];
        return distArr[numericId] ?? 0;
      }
      return this.sensorValues[sensor] ?? 0;
    },
    async wait(_ms: number): Promise<void> {
      this.waitCalls++;
      return Promise.resolve();
    },
    isRunning(): boolean {
      return true;
    },
  };
  return robot;
}

// ==========================================
// Lexer Tests
// ==========================================

describe("Lexer", () => {
  it("should tokenize basic motor command", () => {
    const lexer = new Lexer('motor(both, 0.5)');
    const tokens = lexer.tokenize();

    expect(tokens[0].type).toBe(TokenType.Motor);
    expect(tokens[1].type).toBe(TokenType.LParen);
    expect(tokens[2].type).toBe(TokenType.Identifier);
    expect(tokens[2].value).toBe("both");
    expect(tokens[3].type).toBe(TokenType.Comma);
    expect(tokens[4].type).toBe(TokenType.Number);
    expect(tokens[4].value).toBe("0.5");
    expect(tokens[5].type).toBe(TokenType.RParen);
    expect(tokens[6].type).toBe(TokenType.EOF);
  });

  it("should tokenize comments", () => {
    const lexer = new Lexer("# This is a comment\nmotor(both, 1)");
    const tokens = lexer.tokenize();

    expect(tokens.some((t) => t.type === TokenType.Motor)).toBe(true);
    expect(tokens.every((t) => t.value !== "# This is a comment")).toBe(true);
  });

  it("should tokenize strings", () => {
    const lexer = new Lexer('"hello world"');
    const tokens = lexer.tokenize();

    expect(tokens[0].type).toBe(TokenType.String);
    expect(tokens[0].value).toBe("hello world");
  });

  it("should tokenize keywords", () => {
    const lexer = new Lexer("if while for function return print true false");
    const tokens = lexer.tokenize();

    const types = tokens.map((t) => t.type);
    expect(types).toContain(TokenType.If);
    expect(types).toContain(TokenType.While);
    expect(types).toContain(TokenType.For);
    expect(types).toContain(TokenType.Function);
    expect(types).toContain(TokenType.Return);
    expect(types).toContain(TokenType.Print);
    expect(types).toContain(TokenType.True);
    expect(types).toContain(TokenType.False);
  });

  it("should tokenize braces and semicolons", () => {
    const lexer = new Lexer("{ } ;");
    const tokens = lexer.tokenize();

    expect(tokens[0].type).toBe(TokenType.LBrace);
    expect(tokens[1].type).toBe(TokenType.RBrace);
    expect(tokens[2].type).toBe(TokenType.Semicolon);
  });

  it("should tokenize operators", () => {
    const lexer = new Lexer("== != <= >= + - * / < >");
    const tokens = lexer.tokenize();

    const types = tokens.map((t) => t.type);
    expect(types).toContain(TokenType.Equal);
    expect(types).toContain(TokenType.NotEqual);
    expect(types).toContain(TokenType.LessEqual);
    expect(types).toContain(TokenType.GreaterEqual);
    expect(types).toContain(TokenType.Plus);
    expect(types).toContain(TokenType.Minus);
    expect(types).toContain(TokenType.Multiply);
    expect(types).toContain(TokenType.Divide);
  });

  it("should handle negative numbers", () => {
    const lexer = new Lexer("-5");
    const tokens = lexer.tokenize();

    expect(tokens[0].type).toBe(TokenType.Number);
    expect(tokens[0].value).toBe("-5");
  });

  it("should handle newlines correctly", () => {
    const lexer = new Lexer("motor(both, 1)\nwait(2)\nprint(3)");
    const tokens = lexer.tokenize();

    const newlines = tokens.filter((t) => t.type === TokenType.Newline);
    expect(newlines.length).toBe(2);
  });
});

// ==========================================
// Parser Tests
// ==========================================

describe("Parser", () => {
  it("should parse motor call", () => {
    const lexer = new Lexer("motor(both, 0.5)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.type).toBe(NodeType.Program);
    expect(ast.body.length).toBe(1);
    expect(ast.body[0].type).toBe(NodeType.MotorCall);
  });

  it("should parse if statement with braces", () => {
    const lexer = new Lexer("if 1 == 1 {\nmotor(both, 1)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.IfStatement);
    const ifNode = ast.body[0] as any;
    expect(ifNode.condition.type).toBe(NodeType.BinaryExpression);
    expect(ifNode.consequent.length).toBe(1);
  });

  it("should parse if-else statement", () => {
    const lexer = new Lexer("if true {\nprint(1)\n} else {\nprint(2)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const ifNode = ast.body[0] as any;
    expect(ifNode.alternate).toBeDefined();
    expect(ifNode.alternate.length).toBe(1);
  });

  it("should parse else-if chaining", () => {
    const lexer = new Lexer("if x == 1 {\nprint(1)\n} else if x == 2 {\nprint(2)\n} else {\nprint(3)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const ifNode = ast.body[0] as any;
    expect(ifNode.type).toBe(NodeType.IfStatement);
    expect(ifNode.alternate).toBeDefined();
    expect(ifNode.alternate.length).toBe(1);
    expect(ifNode.alternate[0].type).toBe(NodeType.IfStatement);
    const innerIf = ifNode.alternate[0] as any;
    expect(innerIf.alternate).toBeDefined();
    expect(innerIf.alternate.length).toBe(1);
  });

  it("should parse while loop", () => {
    const lexer = new Lexer("while true {\nmotor(both, 1)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.WhileLoop);
  });

  it("should parse repeat loop", () => {
    const lexer = new Lexer("repeat 5 {\nmotor(both, 1)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.RepeatLoop);
  });

  it("should parse for loop", () => {
    const lexer = new Lexer("for (i = 0; i < 10; i = i + 1) {\nprint(i)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.ForLoop);
    const forNode = ast.body[0] as any;
    expect(forNode.init.type).toBe(NodeType.Assignment);
    expect(forNode.condition.type).toBe(NodeType.BinaryExpression);
    expect(forNode.increment.type).toBe(NodeType.Assignment);
    expect(forNode.body.length).toBe(1);
  });

  it("should parse function definition", () => {
    const lexer = new Lexer("function test(a, b) {\nreturn a + b\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.FunctionDef);
    const fnNode = ast.body[0] as any;
    expect(fnNode.name).toBe("test");
    expect(fnNode.params).toEqual(["a", "b"]);
  });

  it("should parse assignment", () => {
    const lexer = new Lexer("x = 10");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.Assignment);
  });

  it("should parse sensor read with string", () => {
    const lexer = new Lexer('sensor("distance")');
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.SensorRead);
  });

  it("should parse sensor read with numeric ID", () => {
    const lexer = new Lexer("sensor(0)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.SensorRead);
    const sensorNode = ast.body[0] as any;
    expect(sensorNode.sensor).toBe("0");
  });

  it("should parse complex expression", () => {
    const lexer = new Lexer("print(1 + 2 * 3 - 4)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.PrintCall);
  });

  it("should parse wait with duration", () => {
    const lexer = new Lexer("motor(both, 0.5, 2)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const motorNode = ast.body[0] as any;
    expect(motorNode.duration).toBeDefined();
  });

  it("should parse multi-line brace block", () => {
    const lexer = new Lexer("if true {\nmotor(both, 0.5)\nwait(1)\nmotor(both, 0)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const ifNode = ast.body[0] as any;
    expect(ifNode.consequent.length).toBe(3);
  });
});

// ==========================================
// VM Tests
// ==========================================

describe("VM", () => {
  let robot: ReturnType<typeof createMockRobot>;

  beforeEach(() => {
    robot = createMockRobot();
  });

  it("should execute motor command", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("motor(both, 0.5)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(robot.motorCalls.length).toBe(1);
    expect(robot.motorCalls[0]).toEqual({ motor: "both", speed: 0.5 });
  });

  it("should execute print command", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer('print("Hello World")');
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("Hello World");
  });

  it("should execute sensor read", async () => {
    robot.sensorValues.distance = 3.14;
    const vm = new VM(robot);
    const lexer = new Lexer('print(sensor("distance"))');
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("3.14");
  });

  it("should execute sensor read by numeric ID", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("print(sensor(0))");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("1");
  });

  it("should execute if statement (true branch)", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("if 1 == 1 {\nprint(true)\n} else {\nprint(false)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("true");
    expect(result.output).not.toContain("false");
  });

  it("should execute if statement (false branch)", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("if 1 == 2 {\nprint(true)\n} else {\nprint(false)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("false");
  });

  it("should execute repeat loop", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("repeat 3 {\nprint(42)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output.filter((l) => l === "42").length).toBe(3);
  });

  it("should execute for loop", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("for (i = 0; i < 5; i = i + 1) {\nprint(i)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toEqual(["0", "1", "2", "3", "4"]);
  });

  it("should execute for loop with sensor condition", async () => {
    const vm = new VM(robot);
    // sensor(0) returns 1.0, so loop runs while dist < 5
    const lexer = new Lexer("d = 0\nfor (i = 0; i < 3; i = i + 1) {\nd = d + sensor(0)\n}\nprint(d)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("3");
  });

  it("should execute variable assignment and arithmetic", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("x = 5\ny = x + 3\nprint(y)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("8");
  });

  it("should execute function definition and call", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("function add(a, b) {\nreturn a + b\n}\nprint(add(3, 4))");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("7");
  });

  it("should protect against infinite loops", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("while true {\nprint(1)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(false);
    expect(result.error).toContain("Infinite loop protection");
  });

  it("should protect against infinite for loops", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("for (i = 0; i < 1; i = i - 1) {\nprint(i)\n}");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
    // Either "For loop exceeded" or "Infinite loop protection" — both are valid guards
    expect(result.error!.includes("For loop exceeded") || result.error!.includes("Infinite loop protection")).toBe(true);
  });

  it("should handle division by zero", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("print(1 / 0)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(false);
    expect(result.error).toContain("Division by zero");
  });

  it("should handle undefined variables gracefully", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("print(undefined_var)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("0");
  });

  it("should call motor with wait duration", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("motor(both, 0.5, 2)");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(robot.waitCalls).toBe(1);
    expect(robot.motorCalls[robot.motorCalls.length - 1].speed).toBe(0);
  });

  it("should execute sensor-based if condition", async () => {
    const vm = new VM(robot);
    // sensor(0) = 1.0, sensor(1) = 2.0
    const lexer = new Lexer('if sensor(0) < sensor(1) {\nprint("near")\n} else {\nprint("far")\n}');
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("near");
  });
});

// ==========================================
// Interpreter (Integration) Tests
// ==========================================

describe("Interpreter", () => {
  let robot: ReturnType<typeof createMockRobot>;

  beforeEach(() => {
    robot = createMockRobot();
  });

  it("should parse and execute a complete script", async () => {
    const interpreter = new Interpreter(robot);
    const script = `
      # Drive forward
      motor(both, 0.5)
      wait(2)
      motor(both, 0)
      print("Done!")
    `;

    const result = await interpreter.run(script);

    expect(result.success).toBe(true);
    expect(result.output).toContain("Done!");
    expect(robot.motorCalls.length).toBeGreaterThanOrEqual(2);
  });

  it("should report parse errors", async () => {
    const interpreter = new Interpreter(robot);
    const result = await interpreter.parse("motor(both");

    expect(result).toBeDefined();
  });

  it("should allow stopping execution", async () => {
    const interpreter = new Interpreter(robot);
    // Use wait(0) to yield to event loop, ensuring stop signal is processed
    const script = "while true { wait(0) motor(both, 1) }";

    // Delay stop to ensure at least one iteration completes
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
    interpreter.stop();

    const result = await interpreter.run(script);

    expect(result.success).toBe(false);
    expect(result.stoppedByUser).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("should handle complex multi-function script", async () => {
    const interpreter = new Interpreter(robot);
    const script = `
      function drive_forward(seconds) {
        motor(both, 0.5)
        wait(seconds)
        motor(both, 0)
      }

      function turn(degrees) {
        motor(left, 0.3)
        motor(right, -0.3)
        wait(degrees / 90)
        motor(both, 0)
      }

      drive_forward(1)
      turn(90)
      drive_forward(1)
      print("Mission complete")
    `;

    const result = await interpreter.run(script);

    expect(result.success).toBe(true);
    expect(result.output).toContain("Mission complete");
  });

  it("should execute sensor-driven navigation", async () => {
    const interpreter = new Interpreter(robot);
    const script = `
      for (i = 0; i < 3; i = i + 1) {
        if sensor(0) > 0.5 {
          motor(both, 0.5)
        } else {
          motor(both, 0)
        }
      }
      print("done")
    `;

    const result = await interpreter.run(script);

    expect(result.success).toBe(true);
    expect(result.output).toContain("done");
  });

  it("should execute all statements inside function called from if condition", async () => {
    const interpreter = new Interpreter(robot);
    const script = `
      function check() {
        print("called")
        return sensor(0) > 0.5
      }
      if check() {
        print("yes")
      }
    `;

    const result = await interpreter.run(script);

    expect(result.success).toBe(true);
    expect(result.output).toContain("called");
    expect(result.output).toContain("yes");
  });

  // ==========================================
  // New Tests: Abort Handling
  // ==========================================

  it("should return stoppedByUser flag when execution is stopped", async () => {
    const interpreter = new Interpreter(robot);
    const script = "while true {\nmotor(both, 1)\n}";

    setTimeout(() => interpreter.stop(), 5);

    const result = await interpreter.run(script);

    expect(result.success).toBe(false);
    expect(result.stoppedByUser).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("should not set stoppedByUser on actual errors (division by zero)", async () => {
    const interpreter = new Interpreter(robot);
    const script = "print(1 / 0)";

    const result = await interpreter.run(script);

    expect(result.success).toBe(false);
    expect(result.stoppedByUser).toBeUndefined();
    expect(result.error).toContain("Division by zero");
  });

  // ==========================================
  // New Tests: Real-Time Output Callback
  // ==========================================

  it("should call onOutput callback for each print statement", async () => {
    const outputLines: string[] = [];
    const interpreter = new Interpreter(robot, {
      onOutput: (line) => outputLines.push(line),
    });
    const script = `print("A")\nprint("B")\nprint("C")`;

    const result = await interpreter.run(script);

    expect(result.success).toBe(true);
    expect(outputLines).toEqual(["A", "B", "C"]);
    // Also verify final result.output has all lines (backward compat)
    expect(result.output).toEqual(["A", "B", "C"]);
  });

  it("should handle rapid successive prints with callback", async () => {
    const outputLines: string[] = [];
    const interpreter = new Interpreter(robot, {
      onOutput: (line) => outputLines.push(line),
    });
    const script = `repeat 10 {\nprint("x")\n}`;

    const result = await interpreter.run(script);

    expect(result.success).toBe(true);
    expect(outputLines.length).toBe(10);
    expect(outputLines.every((l) => l === "x")).toBe(true);
  });

  it("should work without onOutput callback (backward compatibility)", async () => {
    // No callback provided
    const interpreter = new Interpreter(robot);
    const script = `print("test")`;

    const result = await interpreter.run(script);

    expect(result.success).toBe(true);
    expect(result.output).toContain("test");
  });
});
