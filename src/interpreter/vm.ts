// ==========================================
// EduRoboSim — EduScript Virtual Machine
// ==========================================

import {
  NodeType,
  type ASTNode,
  type ProgramNode,
  type MotorCallNode,
  type SensorReadNode,
  type WaitCallNode,
  type PrintCallNode,
  type IfStatementNode,
  type WhileLoopNode,
  type RepeatLoopNode,
  type ForLoopNode,
  type FunctionDefNode,
  type FunctionCallNode,
  type ReturnStatementNode,
  type AssignmentNode,
  type BinaryExpressionNode,
  type UnaryExpressionNode,
  type IdentifierNode,
  type NumberLiteralNode,
  type StringLiteralNode,
  type BooleanLiteralNode,
  type RobotAPI,
  type ExecutionResult,
} from "../types";
import { logger } from "../utils/logger";

const MAX_ITERATIONS = 100000;
const MAX_CALL_DEPTH = 100;

class ReturnValue {
  constructor(public value: unknown) {}
}

export class VM {
  private robot: RobotAPI;
  private variables: Map<string, unknown> = new Map();
  private functions: Map<string, FunctionDefNode> = new Map();
  private output: string[] = [];
  private iterationCount: number = 0;
  private callDepth: number = 0;
  private aborted: boolean = false;

  constructor(robot: RobotAPI) {
    this.robot = robot;
    logger.info("VM", "Virtual machine created");
  }

  async execute(program: ProgramNode): Promise<ExecutionResult> {
    logger.info("VM", "Starting execution");
    this.output = [];
    this.iterationCount = 0;
    this.aborted = false;
    this.variables = new Map();
    this.functions = new Map();

    try {
      // First pass: collect function definitions
      for (const node of program.body) {
        if (node.type === NodeType.FunctionDef) {
          const fnNode = node as FunctionDefNode;
          this.functions.set(fnNode.name, fnNode);
          logger.debug("VM", `Registered function: ${fnNode.name}`);
        }
      }

      // Second pass: execute
      for (const node of program.body) {
        if (node.type !== NodeType.FunctionDef) {
          await this.executeNode(node);
        }
      }

      logger.info("VM", "Execution complete", { outputLines: this.output.length });
      return {
        success: true,
        output: this.output,
      };
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : String(err);
      logger.error("VM", "Execution error", { error });
      return {
        success: false,
        output: this.output,
        error,
      };
    }
  }

  stop(): void {
    logger.info("VM", "Execution stopped by user");
    this.aborted = true;
  }

  private checkLimits(): void {
    if (this.aborted) {
      throw new Error("Execution stopped by user");
    }

    this.iterationCount++;
    if (this.iterationCount > MAX_ITERATIONS) {
      throw new Error(`Infinite loop protection: exceeded ${MAX_ITERATIONS} iterations`);
    }
  }

  private async executeNode(node: ASTNode): Promise<unknown> {
    this.checkLimits();

    switch (node.type) {
      case NodeType.MotorCall:
        return this.executeMotorCall(node as MotorCallNode);
      case NodeType.SensorRead:
        return this.executeSensorRead(node as SensorReadNode);
      case NodeType.WaitCall:
        return this.executeWaitCall(node as WaitCallNode);
      case NodeType.PrintCall:
        return this.executePrintCall(node as PrintCallNode);
      case NodeType.IfStatement:
        return this.executeIfStatement(node as IfStatementNode);
      case NodeType.WhileLoop:
        return this.executeWhileLoop(node as WhileLoopNode);
      case NodeType.RepeatLoop:
        return this.executeRepeatLoop(node as RepeatLoopNode);
      case NodeType.ForLoop:
        return this.executeForLoop(node as ForLoopNode);
      case NodeType.FunctionCall:
        return this.executeFunctionCall(node as FunctionCallNode);
      case NodeType.ReturnStatement:
        return this.executeReturn(node as ReturnStatementNode);
      case NodeType.Assignment:
        return this.executeAssignment(node as AssignmentNode);
      case NodeType.ExpressionStatement:
        return this.evaluateExpression(node);
      default:
        return this.evaluateExpression(node);
    }
  }

  private async executeMotorCall(node: MotorCallNode): Promise<void> {
    const speed = this.evaluateExpression(node.speed) as number;
    const motor = node.motor;

    logger.debug("VM", `motor(${motor}, ${speed})`);
    this.robot.setMotorSpeed(motor, speed);

    if (node.duration) {
      const duration = this.evaluateExpression(node.duration) as number;
      await this.robot.wait(duration * 1000);
      this.robot.setMotorSpeed(motor, 0);
    }
  }

  private executeSensorRead(node: SensorReadNode): number {
    const value = this.robot.getSensor(node.sensor);
    logger.debug("VM", `sensor(${node.sensor}) = ${value}`);
    return value;
  }

  private async executeWaitCall(node: WaitCallNode): Promise<void> {
    const duration = this.evaluateExpression(node.duration) as number;
    logger.debug("VM", `wait(${duration})`);
    await this.robot.wait(duration * 1000);
  }

  private executePrintCall(node: PrintCallNode): void {
    const value = this.evaluateExpression(node.expression);
    const str = String(value);
    this.output.push(str);
    logger.debug("VM", `print: ${str}`);
  }

  private async executeIfStatement(node: IfStatementNode): Promise<void> {
    const condition = this.evaluateExpression(node.condition);
    if (condition) {
      for (const stmt of node.consequent) {
        await this.executeNode(stmt);
      }
    } else if (node.alternate) {
      for (const stmt of node.alternate) {
        await this.executeNode(stmt);
      }
    }
  }

  private async executeWhileLoop(node: WhileLoopNode): Promise<void> {
    let iterations = 0;
    while (this.evaluateExpression(node.condition)) {
      iterations++;
      if (iterations > MAX_ITERATIONS) {
        throw new Error(`While loop exceeded maximum iterations (${MAX_ITERATIONS})`);
      }
      for (const stmt of node.body) {
        await this.executeNode(stmt);
      }
    }
  }

  private async executeRepeatLoop(node: RepeatLoopNode): Promise<void> {
    const count = this.evaluateExpression(node.count) as number;
    const safeCount = Math.min(Math.floor(count), MAX_ITERATIONS);

    for (let i = 0; i < safeCount; i++) {
      for (const stmt of node.body) {
        await this.executeNode(stmt);
      }
    }
  }

  private async executeForLoop(node: ForLoopNode): Promise<void> {
    this.executeAssignment(node.init as AssignmentNode);
    let iterations = 0;

    while (this.evaluateExpression(node.condition)) {
      iterations++;
      if (iterations > MAX_ITERATIONS) {
        throw new Error(`For loop exceeded maximum iterations (${MAX_ITERATIONS})`);
      }
      for (const stmt of node.body) {
        await this.executeNode(stmt);
      }
      this.executeAssignment(node.increment as AssignmentNode);
    }
  }

  private async executeFunctionCall(node: FunctionCallNode): Promise<unknown> {
    const fn = this.functions.get(node.name);
    if (!fn) {
      throw new Error(`Undefined function: ${node.name}`);
    }

    this.callDepth++;
    if (this.callDepth > MAX_CALL_DEPTH) {
      throw new Error(`Maximum call depth exceeded (${MAX_CALL_DEPTH})`);
    }

    // Save current scope
    const savedVars = new Map(this.variables);

    // Bind parameters
    for (let i = 0; i < fn.params.length; i++) {
      const value = i < node.args.length ? this.evaluateExpression(node.args[i]) : 0;
      this.variables.set(fn.params[i], value);
    }

    let result: unknown = undefined;
    try {
      for (const stmt of fn.body) {
        const ret = await this.executeNode(stmt);
        if (ret instanceof ReturnValue) {
          result = ret.value;
          break;
        }
      }
    } catch (err) {
      this.variables = savedVars;
      this.callDepth--;
      throw err;
    }

    // Restore scope
    this.variables = savedVars;
    this.callDepth--;
    return result;
  }

  private executeReturn(node: ReturnStatementNode): ReturnValue {
    const value = node.value ? this.evaluateExpression(node.value) : undefined;
    return new ReturnValue(value);
  }

  private executeAssignment(node: AssignmentNode): void {
    const value = this.evaluateExpression(node.value);
    this.variables.set(node.name, value);
    logger.debug("VM", `variable ${node.name} = ${value}`);
  }

  private evaluateExpression(node: ASTNode): unknown {
    switch (node.type) {
      case NodeType.NumberLiteral:
        return (node as NumberLiteralNode).value;
      case NodeType.StringLiteral:
        return (node as StringLiteralNode).value;
      case NodeType.BooleanLiteral:
        return (node as BooleanLiteralNode).value;
      case NodeType.Identifier:
        return this.evaluateIdentifier(node as IdentifierNode);
      case NodeType.BinaryExpression:
        return this.evaluateBinary(node as BinaryExpressionNode);
      case NodeType.UnaryExpression:
        return this.evaluateUnary(node as UnaryExpressionNode);
      case NodeType.SensorRead:
        return this.executeSensorRead(node as SensorReadNode);
      case NodeType.FunctionCall:
        // Synchronous function call (for expressions)
        const fn = this.functions.get((node as FunctionCallNode).name);
        if (!fn) {
          throw new Error(`Undefined function: ${(node as FunctionCallNode).name}`);
        }
        // For expression context, we evaluate synchronously
        return this.evaluateFunctionSync(node as FunctionCallNode);
      default:
        logger.warn("VM", `Cannot evaluate node type: ${node.type}`);
        return 0;
    }
  }

  private evaluateIdentifier(node: IdentifierNode): unknown {
    const value = this.variables.get(node.name);
    if (value === undefined) {
      logger.warn("VM", `Undefined variable: ${node.name}, defaulting to 0`);
      return 0;
    }
    return value;
  }

  private evaluateBinary(node: BinaryExpressionNode): unknown {
    const left = this.evaluateExpression(node.left);
    const right = this.evaluateExpression(node.right);

    switch (node.operator) {
      case "+": return (left as number) + (right as number);
      case "-": return (left as number) - (right as number);
      case "*": return (left as number) * (right as number);
      case "/": {
        const r = right as number;
        if (r === 0) throw new Error("Division by zero");
        return (left as number) / r;
      }
      case "==": return left === right;
      case "!=": return left !== right;
      case "<": return (left as number) < (right as number);
      case ">": return (left as number) > (right as number);
      case "<=": return (left as number) <= (right as number);
      case ">=": return (left as number) >= (right as number);
      case "and": return left && right;
      case "or": return left || right;
      default:
        logger.warn("VM", `Unknown operator: ${node.operator}`);
        return 0;
    }
  }

  private evaluateUnary(node: UnaryExpressionNode): unknown {
    const operand = this.evaluateExpression(node.operand);
    switch (node.operator) {
      case "-": return -(operand as number);
      case "not": return !operand;
      default:
        logger.warn("VM", `Unknown unary operator: ${node.operator}`);
        return operand;
    }
  }

  private evaluateFunctionSync(node: FunctionCallNode): unknown {
    const fn = this.functions.get(node.name);
    if (!fn) return 0;

    const savedVars = new Map(this.variables);
    for (let i = 0; i < fn.params.length; i++) {
      const value = i < node.args.length ? this.evaluateExpression(node.args[i]) : 0;
      this.variables.set(fn.params[i], value);
    }

    // For synchronous evaluation in expressions, only support simple bodies
    let result: unknown = 0;
    for (const stmt of fn.body) {
      if (stmt.type === NodeType.ReturnStatement) {
        result = (stmt as ReturnStatementNode).value
          ? this.evaluateExpression((stmt as ReturnStatementNode).value!)
          : 0;
        break;
      }
    }

    this.variables = savedVars;
    return result;
  }
}
