// ==========================================
// EduRoboSim — Simple Test Runner (no Vite)
// ==========================================
/// <reference types="node" />

import type { RobotAPI } from "../../types";

// ==========================================
// Assertions
// ==========================================

let passed = 0;
let failed = 0;
const failures: string[] = [];

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed++;
    const msg = `  FAIL: ${message}`;
    failures.push(msg);
    console.error(msg);
  } else {
    passed++;
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) {
    failed++;
    const msg = `  FAIL: ${message}\n    Expected: ${JSON.stringify(expected)}\n    Actual:   ${JSON.stringify(actual)}`;
    failures.push(msg);
    console.error(msg);
  } else {
    passed++;
  }
}

// ==========================================
// Mock Robot
// ==========================================

interface MockRobot extends RobotAPI {
  motorCalls: Array<{ motor: string; speed: number }>;
  sensorValues: Record<string, number>;
  waitCalls: number;
}

function createMockRobot(): MockRobot {
  return {
    motorCalls: [],
    sensorValues: { distance: 2.5, encoder: 0, gyro: 0 },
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
}

// ==========================================
// Test Suites
// ==========================================

import { logger } from "../../utils/logger";
logger.setLevel(3); // Only errors

import { Lexer } from "../lexer";
import { Parser } from "../parser";
import { VM } from "../vm";
import { Interpreter } from "../index";
import { TokenType, NodeType } from "../../types";

async function runLexerTests() {
  console.log("\n=== Lexer Tests ===");

  // Test 1: Basic motor command
  {
    const lexer = new Lexer("motor(both, 0.5)");
    const tokens = lexer.tokenize();
    assertEqual(tokens[0].type, TokenType.Motor, "motor token type");
    assertEqual(tokens[2].value, "both", "motor name");
    assertEqual(tokens[4].value, "0.5", "motor speed value");
  }

  // Test 2: Comments
  {
    const lexer = new Lexer("# comment\nmotor(both, 1)");
    const tokens = lexer.tokenize();
    assert(tokens.some((t) => t.type === TokenType.Motor), "comment skipped, motor found");
  }

  // Test 3: Strings
  {
    const lexer = new Lexer('"hello world"');
    const tokens = lexer.tokenize();
    assertEqual(tokens[0].type, TokenType.String, "string token type");
    assertEqual(tokens[0].value, "hello world", "string value");
  }

  // Test 4: Keywords
  {
    const lexer = new Lexer("if while end function return print true false");
    const tokens = lexer.tokenize();
    const types = new Set(tokens.map((t) => t.type));
    assert(types.has(TokenType.If), "if keyword");
    assert(types.has(TokenType.While), "while keyword");
    assert(types.has(TokenType.End), "end keyword");
    assert(types.has(TokenType.Function), "function keyword");
    assert(types.has(TokenType.Return), "return keyword");
    assert(types.has(TokenType.Print), "print keyword");
    assert(types.has(TokenType.True), "true keyword");
    assert(types.has(TokenType.False), "false keyword");
  }

  // Test 5: Operators
  {
    const lexer = new Lexer("== != <= >= + - * /");
    const tokens = lexer.tokenize();
    const types = tokens.map((t) => t.type);
    assert(types.includes(TokenType.Equal), "== operator");
    assert(types.includes(TokenType.NotEqual), "!= operator");
    assert(types.includes(TokenType.LessEqual), "<= operator");
    assert(types.includes(TokenType.GreaterEqual), ">= operator");
  }

  // Test 6: Negative numbers
  {
    const lexer = new Lexer("-5");
    const tokens = lexer.tokenize();
    assertEqual(tokens[0].type, TokenType.Number, "negative number type");
    assertEqual(tokens[0].value, "-5", "negative number value");
  }

  // Test 7: Newlines
  {
    const lexer = new Lexer("a\nb\nc");
    const tokens = lexer.tokenize();
    const newlines = tokens.filter((t) => t.type === TokenType.Newline);
    assertEqual(newlines.length, 2, "two newlines");
  }
}

async function runParserTests() {
  console.log("\n=== Parser Tests ===");

  function parseSource(source: string) {
    const lexer = new Lexer(source);
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    return parser.parse();
  }

  // Test 1: Motor call
  {
    const ast = parseSource("motor(both, 0.5)");
    assertEqual(ast.body.length, 1, "one statement");
    assertEqual(ast.body[0].type, NodeType.MotorCall, "motor call type");
  }

  // Test 2: If statement
  {
    const ast = parseSource("if 1 == 1\nmotor(both, 1)\nend");
    assertEqual(ast.body[0].type, NodeType.IfStatement, "if statement type");
    const ifNode = ast.body[0] as any;
    assertEqual(ifNode.condition.type, NodeType.BinaryExpression, "binary condition");
    assertEqual(ifNode.consequent.length, 1, "one consequent stmt");
  }

  // Test 3: If-else
  {
    const ast = parseSource("if true\nprint(1)\nelse\nprint(2)\nend");
    const ifNode = ast.body[0] as any;
    assert(ifNode.alternate !== undefined, "has alternate branch");
    assertEqual(ifNode.alternate.length, 1, "one alternate stmt");
  }

  // Test 4: While loop
  {
    const ast = parseSource("while true\nmotor(both, 1)\nend");
    assertEqual(ast.body[0].type, NodeType.WhileLoop, "while loop type");
  }

  // Test 5: Repeat loop
  {
    const ast = parseSource("repeat 5\nmotor(both, 1)\nend");
    assertEqual(ast.body[0].type, NodeType.RepeatLoop, "repeat loop type");
  }

  // Test 6: Function definition
  {
    const ast = parseSource("function test(a, b)\nreturn a + b\nend");
    assertEqual(ast.body[0].type, NodeType.FunctionDef, "function def type");
    const fnNode = ast.body[0] as any;
    assertEqual(fnNode.name, "test", "function name");
    assertEqual(fnNode.params, ["a", "b"], "function params");
  }

  // Test 7: Assignment
  {
    const ast = parseSource("x = 10");
    assertEqual(ast.body[0].type, NodeType.Assignment, "assignment type");
  }

  // Test 8: Sensor read
  {
    const ast = parseSource('sensor("distance")');
    assertEqual(ast.body[0].type, NodeType.SensorRead, "sensor read type");
  }

  // Test 9: Print with complex expression
  {
    const ast = parseSource("print(1 + 2 * 3 - 4)");
    assertEqual(ast.body[0].type, NodeType.PrintCall, "print call type");
  }

  // Test 10: Motor with duration
  {
    const ast = parseSource("motor(both, 0.5, 2)");
    const motorNode = ast.body[0] as any;
    assert(motorNode.duration !== undefined, "has duration");
  }
}

async function runVMTests() {
  console.log("\n=== VM Tests ===");

  // Test 1: Motor command
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("motor(both, 0.5)").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "motor command success");
    assertEqual(robot.motorCalls.length, 1, "one motor call");
    assertEqual(robot.motorCalls[0], { motor: "both", speed: 0.5 }, "motor params");
  }

  // Test 2: Print command
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer('print("Hello World")').tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "print success");
    assert(result.output.includes("Hello World"), "print output");
  }

  // Test 3: Sensor read
  {
    const robot = createMockRobot();
    robot.sensorValues.distance = 3.14;
    const vm = new VM(robot);
    const ast = new Parser(new Lexer('print(sensor("distance"))').tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "sensor read success");
    assert(result.output.includes("3.14"), "sensor value output");
  }

  // Test 4: If true branch
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("if 1 == 1\nprint(true)\nelse\nprint(false)\nend").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "if true branch success");
    assert(result.output.includes("true"), "if true output");
    assert(!result.output.includes("false"), "if true no false");
  }

  // Test 5: If false branch
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("if 1 == 2\nprint(true)\nelse\nprint(false)\nend").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "if false branch success");
    assert(result.output.includes("false"), "if false output");
  }

  // Test 6: Repeat loop
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("repeat 3\nprint(42)\nend").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "repeat loop success");
    assertEqual(result.output.filter((l) => l === "42").length, 3, "repeat 3 times");
  }

  // Test 7: Variables and arithmetic
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("x = 5\ny = x + 3\nprint(y)").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "arithmetic success");
    assert(result.output.includes("8"), "arithmetic result");
  }

  // Test 8: Function definition and call
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("function add(a, b)\nreturn a + b\nend\nprint(add(3, 4))").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "function call success");
    assert(result.output.includes("7"), "function result");
  }

  // Test 9: Infinite loop protection
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("while true\nprint(1)\nend").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(!result.success, "infinite loop detected");
    assert(result.error?.includes("Infinite loop protection") ?? false, "error message");
  }

  // Test 10: Division by zero
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("print(1 / 0)").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(!result.success, "division by zero error");
    assert(result.error?.includes("Division by zero") ?? false, "error message");
  }

  // Test 11: Undefined variables
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("print(undefined_var)").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "undefined var handled gracefully");
    assert(result.output.includes("0"), "default to 0");
  }

  // Test 12: Motor with wait duration
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("motor(both, 0.5, 2)").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "motor with duration success");
    assertEqual(robot.waitCalls, 1, "wait called");
    assertEqual(robot.motorCalls[robot.motorCalls.length - 1].speed, 0, "motor stopped after wait");
  }
}

async function runInterpreterTests() {
  console.log("\n=== Interpreter (Integration) Tests ===");

  // Test 1: Complete script
  {
    const robot = createMockRobot();
    const interpreter = new Interpreter(robot);
    const script = `
      motor(both, 0.5)
      wait(2)
      motor(both, 0)
      print("Done!")
    `;
    const result = await interpreter.run(script);
    assert(result.success, "complete script success");
    assert(result.output.includes("Done!"), "output includes Done!");
    assert(robot.motorCalls.length >= 2, "motor called multiple times");
  }

  // Test 2: Parse method
  {
    const robot = createMockRobot();
    const interpreter = new Interpreter(robot);
    const { ast, errors } = interpreter.parse("motor(both, 1)\nprint(42)");
    assertEqual(errors.length, 0, "no parse errors");
    assertEqual(ast.body.length, 2, "two statements");
  }

  // Test 3: Stopping execution
  {
    const robot = createMockRobot();
    const interpreter = new Interpreter(robot);
    setTimeout(() => interpreter.stop(), 5);
    const result = await interpreter.run("while true\nmotor(both, 1)\nend");
    assert(!result.success, "stopped execution fails");
  }

  // Test 4: Multi-function script
  {
    const robot = createMockRobot();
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
    assert(result.success, "multi-function script success");
    assert(result.output.includes("Mission complete"), "mission complete output");
  }
}

// ==========================================
// Main
// ==========================================

async function main() {
  console.log("EduRoboSim Test Suite");
  console.log("=".repeat(50));

  try {
    await runLexerTests();
  } catch (e) {
    console.error("Lexer tests crashed:", e);
  }

  try {
    await runParserTests();
  } catch (e) {
    console.error("Parser tests crashed:", e);
  }

  try {
    await runVMTests();
  } catch (e) {
    console.error("VM tests crashed:", e);
  }

  try {
    await runInterpreterTests();
  } catch (e) {
    console.error("Interpreter tests crashed:", e);
  }

  console.log("\n" + "=".repeat(50));
  console.log(`Results: ${passed} passed, ${failed} failed`);

  if (failures.length > 0) {
    console.log("\nFailures:");
    for (const f of failures) {
      console.log(f);
    }
  }

  process.exit(failed > 0 ? 1 : 0);
}

main();
