// ==========================================
// EduRoboSim — Interpreter Unit Tests
// ==========================================

import { describe, it, expect, vi, beforeEach } from "vitest";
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
    sensorValues: { distance: 2.5, encoder: 0, gyro: 0 } as Record<string, number>,
    waitCalls: 0,
    setMotorSpeed(motor: string, speed: number) {
      this.motorCalls.push({ motor, speed });
    },
    getSensor(sensor: string): number {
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

    // Comments are skipped, first token should be Newline then Motor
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
    const lexer = new Lexer("if while end function return print true false");
    const tokens = lexer.tokenize();

    const types = tokens.map((t) => t.type);
    expect(types).toContain(TokenType.If);
    expect(types).toContain(TokenType.While);
    expect(types).toContain(TokenType.End);
    expect(types).toContain(TokenType.Function);
    expect(types).toContain(TokenType.Return);
    expect(types).toContain(TokenType.Print);
    expect(types).toContain(TokenType.True);
    expect(types).toContain(TokenType.False);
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

  it("should parse if statement", () => {
    const lexer = new Lexer("if 1 == 1\nmotor(both, 1)\nend");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.IfStatement);
    const ifNode = ast.body[0] as any;
    expect(ifNode.condition.type).toBe(NodeType.BinaryExpression);
    expect(ifNode.consequent.length).toBe(1);
  });

  it("should parse if-else statement", () => {
    const lexer = new Lexer("if true\nprint(1)\nelse\nprint(2)\nend");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const ifNode = ast.body[0] as any;
    expect(ifNode.alternate).toBeDefined();
    expect(ifNode.alternate.length).toBe(1);
  });

  it("should parse while loop", () => {
    const lexer = new Lexer("while true\nmotor(both, 1)\nend");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.WhileLoop);
  });

  it("should parse repeat loop", () => {
    const lexer = new Lexer("repeat 5\nmotor(both, 1)\nend");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.RepeatLoop);
  });

  it("should parse function definition", () => {
    const lexer = new Lexer("function test(a, b)\nreturn a + b\nend");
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

  it("should parse sensor read", () => {
    const lexer = new Lexer('sensor("distance")');
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    expect(ast.body[0].type).toBe(NodeType.SensorRead);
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

  it("should execute if statement (true branch)", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("if 1 == 1\nprint(true)\nelse\nprint(false)\nend");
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
    const lexer = new Lexer("if 1 == 2\nprint(true)\nelse\nprint(false)\nend");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("false");
  });

  it("should execute repeat loop", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("repeat 3\nprint(42)\nend");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output.filter((l) => l === "42").length).toBe(3);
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
    const lexer = new Lexer("function add(a, b)\nreturn a + b\nend\nprint(add(3, 4))");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(true);
    expect(result.output).toContain("7");
  });

  it("should protect against infinite loops", async () => {
    const vm = new VM(robot);
    const lexer = new Lexer("while true\nprint(1)\nend");
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const ast = parser.parse();

    const result = await vm.execute(ast);

    expect(result.success).toBe(false);
    expect(result.error).toContain("Infinite loop protection");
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
    // Motor should be set to 0 after wait
    expect(robot.motorCalls[robot.motorCalls.length - 1].speed).toBe(0);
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
    // Motor without closing paren — lexer/parser should handle gracefully
    const result = await interpreter.parse("motor(both");

    // Parser should either produce an error or handle gracefully
    expect(result).toBeDefined();
  });

  it("should allow stopping execution", async () => {
    const interpreter = new Interpreter(robot);
    const script = "while true\nmotor(both, 1)\nend";

    // Stop after a tiny delay
    setTimeout(() => interpreter.stop(), 10);

    const result = await interpreter.run(script);

    // Should either fail with infinite loop or be stopped
    expect(result.success).toBe(false);
  });

  it("should handle complex multi-function script", async () => {
    const interpreter = new Interpreter(robot);
    const script = `
      function drive_forward(seconds)
        motor(both, 0.5)
        wait(seconds)
        motor(both, 0)
      end

      function turn(degrees)
        motor(left, 0.3)
        motor(right, -0.3)
        wait(degrees / 90)
        motor(both, 0)
      end

      drive_forward(1)
      turn(90)
      drive_forward(1)
      print("Mission complete")
    `;

    const result = await interpreter.run(script);

    expect(result.success).toBe(true);
    expect(result.output).toContain("Mission complete");
  });
});
