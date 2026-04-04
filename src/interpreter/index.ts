// ==========================================
// EduRoboSim — EduScript Interpreter (public API)
// ==========================================

import { Lexer } from "./lexer";
import { Parser } from "./parser";
import { VM } from "./vm";
import { type RobotAPI, type ExecutionResult, type ProgramNode, type LevelConstraints } from "../types";
import { validateScript } from "./validator";
import { logger } from "../utils/logger";

export class Interpreter {
  private robot: RobotAPI;
  private vm: VM | null = null;
  private currentProgram: ProgramNode | null = null;
  private onOutput?: (line: string) => void;

  constructor(robot: RobotAPI, options?: { onOutput?: (line: string) => void }) {
    this.robot = robot;
    this.onOutput = options?.onOutput;
    logger.info("Interpreter", "Created interpreter");
  }

  /** Parse source code into AST without executing */
  parse(source: string): { ast: ProgramNode; errors: string[] } {
    const errors: string[] = [];

    try {
      const lexer = new Lexer(source);
      const tokens = lexer.tokenize();

      const parser = new Parser(tokens);
      const ast = parser.parse();

      return { ast, errors };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(msg);
      logger.error("Interpreter", "Parse error", { error: msg });
      return {
        ast: { type: "Program" as any, line: 1, body: [] } as ProgramNode,
        errors,
      };
    }
  }

  /** Execute source code with optional level constraints */
  async run(source: string, constraints?: LevelConstraints): Promise<ExecutionResult> {
    logger.info("Interpreter", "Running script", { length: source.length });

    const { ast, errors } = this.parse(source);
    if (errors.length > 0) {
      return {
        success: false,
        output: [],
        error: errors[0],
      };
    }

    // Validate against constraints if provided
    if (constraints) {
      const validation = validateScript(ast, constraints);
      if (!validation.success) {
        return {
          success: false,
          output: [],
          error: validation.error,
        };
      }
    }

    this.currentProgram = ast;
    this.vm = new VM(this.robot, { onOutput: this.onOutput });
    const result = await this.vm.execute(ast);
    return result;
  }

  /** Stop current execution */
  stop(): void {
    if (this.vm) {
      this.vm.stop();
      this.vm = null;
    }
  }

  /** Get current AST for visualization */
  getAST(): ProgramNode | null {
    return this.currentProgram;
  }
}

export { Lexer } from "./lexer";
export { Parser } from "./parser";
export { VM } from "./vm";
