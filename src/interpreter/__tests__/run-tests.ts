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
    sensorValues: { distance: 2.5, encoder: 0, left_encoder: 0, right_encoder: 0, gyro: 0 },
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
    const lexer = new Lexer("if while for function return print true false");
    const tokens = lexer.tokenize();
    const types = new Set(tokens.map((t) => t.type));
    assert(types.has(TokenType.If), "if keyword");
    assert(types.has(TokenType.While), "while keyword");
    assert(types.has(TokenType.For), "for keyword");
    assert(types.has(TokenType.Function), "function keyword");
    assert(types.has(TokenType.Return), "return keyword");
    assert(types.has(TokenType.Print), "print keyword");
    assert(types.has(TokenType.True), "true keyword");
    assert(types.has(TokenType.False), "false keyword");
  }

  // Test 5: Braces and semicolons
  {
    const lexer = new Lexer("{ } ;");
    const tokens = lexer.tokenize();
    assertEqual(tokens[0].type, TokenType.LBrace, "left brace");
    assertEqual(tokens[1].type, TokenType.RBrace, "right brace");
    assertEqual(tokens[2].type, TokenType.Semicolon, "semicolon");
  }

  // Test 6: Operators
  {
    const lexer = new Lexer("== != <= >= + - * /");
    const tokens = lexer.tokenize();
    const types = tokens.map((t) => t.type);
    assert(types.includes(TokenType.Equal), "== operator");
    assert(types.includes(TokenType.NotEqual), "!= operator");
    assert(types.includes(TokenType.LessEqual), "<= operator");
    assert(types.includes(TokenType.GreaterEqual), ">= operator");
  }

  // Test 7: Negative numbers
  {
    const lexer = new Lexer("-5");
    const tokens = lexer.tokenize();
    assertEqual(tokens[0].type, TokenType.Number, "negative number type");
    assertEqual(tokens[0].value, "-5", "negative number value");
  }

  // Test 8: Newlines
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

  // Test 2: If statement with braces
  {
    const ast = parseSource("if 1 == 1 {\nmotor(both, 1)\n}");
    assertEqual(ast.body[0].type, NodeType.IfStatement, "if statement type");
    const ifNode = ast.body[0] as any;
    assertEqual(ifNode.condition.type, NodeType.BinaryExpression, "binary condition");
    assertEqual(ifNode.consequent.length, 1, "one consequent stmt");
  }

  // Test 3: If-else with braces
  {
    const ast = parseSource("if true {\nprint(1)\n} else {\nprint(2)\n}");
    const ifNode = ast.body[0] as any;
    assert(ifNode.alternate !== undefined, "has alternate branch");
    assertEqual(ifNode.alternate.length, 1, "one alternate stmt");
  }

  // Test 4: Else-if chaining
  {
    const ast = parseSource("if x == 1 {\nprint(1)\n} else if x == 2 {\nprint(2)\n} else {\nprint(3)\n}");
    const ifNode = ast.body[0] as any;
    assertEqual(ifNode.type, NodeType.IfStatement, "if statement type");
    assert(ifNode.alternate !== undefined, "has alternate");
    assertEqual(ifNode.alternate.length, 1, "one alternate stmt");
    assertEqual(ifNode.alternate[0].type, NodeType.IfStatement, "nested if in else");
    const innerIf = ifNode.alternate[0] as any;
    assert(innerIf.alternate !== undefined, "inner else block");
  }

  // Test 5: While loop
  {
    const ast = parseSource("while true {\nmotor(both, 1)\n}");
    assertEqual(ast.body[0].type, NodeType.WhileLoop, "while loop type");
  }

  // Test 6: Repeat loop
  {
    const ast = parseSource("repeat 5 {\nmotor(both, 1)\n}");
    assertEqual(ast.body[0].type, NodeType.RepeatLoop, "repeat loop type");
  }

  // Test 7: For loop
  {
    const ast = parseSource("for (i = 0; i < 10; i = i + 1) {\nprint(i)\n}");
    assertEqual(ast.body[0].type, NodeType.ForLoop, "for loop type");
    const forNode = ast.body[0] as any;
    assertEqual(forNode.init.type, NodeType.Assignment, "init is assignment");
    assertEqual(forNode.condition.type, NodeType.BinaryExpression, "condition is binary");
    assertEqual(forNode.increment.type, NodeType.Assignment, "increment is assignment");
    assertEqual(forNode.body.length, 1, "one body stmt");
  }

  // Test 8: Function definition
  {
    const ast = parseSource("function test(a, b) {\nreturn a + b\n}");
    assertEqual(ast.body[0].type, NodeType.FunctionDef, "function def type");
    const fnNode = ast.body[0] as any;
    assertEqual(fnNode.name, "test", "function name");
    assertEqual(fnNode.params, ["a", "b"], "function params");
  }

  // Test 9: Assignment
  {
    const ast = parseSource("x = 10");
    assertEqual(ast.body[0].type, NodeType.Assignment, "assignment type");
  }

  // Test 10: Sensor read with string
  {
    const ast = parseSource('sensor("distance")');
    assertEqual(ast.body[0].type, NodeType.SensorRead, "sensor read type");
  }

  // Test 11: Sensor read with numeric ID
  {
    const ast = parseSource("sensor(0)");
    assertEqual(ast.body[0].type, NodeType.SensorRead, "sensor read type");
    const sensorNode = ast.body[0] as any;
    assertEqual(sensorNode.sensor, "0", "numeric sensor ID");
  }

  // Test 12: Print with complex expression
  {
    const ast = parseSource("print(1 + 2 * 3 - 4)");
    assertEqual(ast.body[0].type, NodeType.PrintCall, "print call type");
  }

  // Test 13: Motor with duration
  {
    const ast = parseSource("motor(both, 0.5, 2)");
    const motorNode = ast.body[0] as any;
    assert(motorNode.duration !== undefined, "has duration");
  }

  // Test 14: Multi-line brace block
  {
    const ast = parseSource("if true {\nmotor(both, 0.5)\nwait(1)\nmotor(both, 0)\n}");
    const ifNode = ast.body[0] as any;
    assertEqual(ifNode.consequent.length, 3, "three stmts in block");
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

  // Test 4: Sensor read by numeric ID
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("print(sensor(0))").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "numeric sensor read success");
    assert(result.output.includes("1"), "sensor(0) returns 1.0");
  }

  // Test 5: If true branch
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("if 1 == 1 {\nprint(true)\n} else {\nprint(false)\n}").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "if true branch success");
    assert(result.output.includes("true"), "if true output");
    assert(!result.output.includes("false"), "if true no false");
  }

  // Test 6: If false branch
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("if 1 == 2 {\nprint(true)\n} else {\nprint(false)\n}").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "if false branch success");
    assert(result.output.includes("false"), "if false output");
  }

  // Test 7: Repeat loop
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("repeat 3 {\nprint(42)\n}").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "repeat loop success");
    assertEqual(result.output.filter((l) => l === "42").length, 3, "repeat 3 times");
  }

  // Test 8: For loop
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("for (i = 0; i < 5; i = i + 1) {\nprint(i)\n}").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "for loop success");
    assertEqual(result.output, ["0", "1", "2", "3", "4"], "for loop output");
  }

  // Test 9: Variables and arithmetic
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("x = 5\ny = x + 3\nprint(y)").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "arithmetic success");
    assert(result.output.includes("8"), "arithmetic result");
  }

  // Test 10: Function definition and call
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("function add(a, b) {\nreturn a + b\n}\nprint(add(3, 4))").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "function call success");
    assert(result.output.includes("7"), "function result");
  }

  // Test 11: Infinite loop protection
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("while true {\nprint(1)\n}").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(!result.success, "infinite loop detected");
    assert(result.error?.includes("Infinite loop protection") ?? false, "error message");
  }

  // Test 12: Infinite for loop protection
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("for (i = 0; i < 1; i = i - 1) {\nprint(i)\n}").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(!result.success, "infinite for loop detected");
    assert((result.error?.includes("For loop exceeded") || result.error?.includes("Infinite loop protection")) ?? false, "error message");
  }

  // Test 13: Division by zero
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("print(1 / 0)").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(!result.success, "division by zero error");
    assert(result.error?.includes("Division by zero") ?? false, "error message");
  }

  // Test 14: Undefined variables
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("print(undefined_var)").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "undefined var handled gracefully");
    assert(result.output.includes("0"), "default to 0");
  }

  // Test 15: Motor with wait duration
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer("motor(both, 0.5, 2)").tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "motor with duration success");
    assertEqual(robot.waitCalls, 1, "wait called");
    assertEqual(robot.motorCalls[robot.motorCalls.length - 1].speed, 0, "motor stopped after wait");
  }

  // Test 16: Sensor-based if condition
  {
    const robot = createMockRobot();
    const vm = new VM(robot);
    const ast = new Parser(new Lexer('if sensor(0) < sensor(1) {\nprint("near")\n} else {\nprint("far")\n}').tokenize()).parse();
    const result = await vm.execute(ast);
    assert(result.success, "sensor if success");
    assert(result.output.includes("near"), "sensor(0) < sensor(1) is true");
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
    const result = await interpreter.run("while true {\nmotor(both, 1)\n}");
    assert(!result.success, "stopped execution fails");
  }

  // Test 4: Multi-function script
  {
    const robot = createMockRobot();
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
    assert(result.success, "multi-function script success");
    assert(result.output.includes("Mission complete"), "mission complete output");
  }

  // Test 5: Sensor-driven navigation
  {
    const robot = createMockRobot();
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
    assert(result.success, "sensor navigation success");
    assert(result.output.includes("done"), "done output");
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
