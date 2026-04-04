// ==========================================
// EduRoboSim — Script Validator
// Checks AST against level constraints
// ==========================================

import { NodeType, type ASTNode, type ProgramNode, type LevelConstraints } from "../types";

/**
 * Result of script validation
 */
export interface ValidationResult {
  success: boolean;
  error?: string;
  forbiddenCommand?: string;
}

/**
 * Map node types to human-readable command names used in constraints
 */
const NODE_TYPE_TO_COMMAND: Record<string, string> = {
  [NodeType.MotorCall]: "motor",
  [NodeType.SensorRead]: "sensor",
  [NodeType.WaitCall]: "wait",
  [NodeType.PrintCall]: "print",
  [NodeType.IfStatement]: "if",
  [NodeType.WhileLoop]: "while",
  [NodeType.ForLoop]: "for",
  [NodeType.RepeatLoop]: "repeat",
  [NodeType.FunctionDef]: "function",
  [NodeType.FunctionCall]: "function_call",
};

/**
 * Recursively validates AST against level constraints.
 */
export function validateScript(program: ProgramNode, constraints: LevelConstraints): ValidationResult {
  const { allowedCommands, forbiddenCommands } = constraints;
  
  // If no constraints, everything is allowed
  if (!allowedCommands && !forbiddenCommands) {
    return { success: true };
  }

  const errors: string[] = [];
  
  /**
   * Internal recursive walker
   */
  function walk(node: ASTNode): boolean {
    const commandName = NODE_TYPE_TO_COMMAND[node.type];
    
    // 1. Check if specific command is forbidden
    if (commandName && forbiddenCommands?.includes(commandName)) {
      errors.push(`Команда '${commandName}' запрещена в этом уроке.`);
      return false;
    }

    // 2. Check if specific command is NOT in allowed list (if allowed list exists)
    if (commandName && allowedCommands && !allowedCommands.includes(commandName)) {
      errors.push(`Команда '${commandName}' недоступна в этом уроке. Разрешены: ${allowedCommands.join(", ")}`);
      return false;
    }

    // Recursive check children
    const anyNode = node as any;
    if (anyNode.body && Array.isArray(anyNode.body)) {
      for (const child of anyNode.body) if (!walk(child)) return false;
    }
    if (anyNode.consequent && Array.isArray(anyNode.consequent)) {
      for (const child of anyNode.consequent) if (!walk(child)) return false;
    }
    if (anyNode.alternate && Array.isArray(anyNode.alternate)) {
      for (const child of anyNode.alternate) if (!walk(child)) return false;
    }
    if (anyNode.expression) {
      if (!walk(anyNode.expression)) return false;
    }
    if (anyNode.condition) {
      if (!walk(anyNode.condition)) return false;
    }
    if (anyNode.value && typeof anyNode.value === "object" && anyNode.value.type) {
      if (!walk(anyNode.value)) return false;
    }

    return true;
  }

  // Start walking from the program body
  for (const node of program.body) {
    if (!walk(node)) {
      return { success: false, error: errors[0] };
    }
  }

  return { success: true };
}
