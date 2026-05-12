// ==========================================
// EduRoboSim — EduScript Parser (AST builder)
// ==========================================

import {
  TokenType,
  type Token,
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
} from "../types";
import { logger } from "../utils/logger";

export class Parser {
  private tokens: Token[];
  private position: number = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
    logger.debug("Parser", "Created parser", { tokenCount: tokens.length });
  }

  parse(): ProgramNode {
    logger.info("Parser", "Starting parsing");
    this.position = 0;
    const body: ASTNode[] = [];

    while (!this.check(TokenType.EOF)) {
      this.skipNewlines();
      if (this.check(TokenType.EOF)) break;

      const stmt = this.parseStatement();
      if (stmt) {
        body.push(stmt);
      }
    }

    const program: ProgramNode = {
      type: NodeType.Program,
      line: 1,
      body,
    };

    logger.info("Parser", "Parsing complete", { nodeCount: body.length });
    return program;
  }

  /** Parse a brace-delimited block: { statements } */
  private parseBlock(): ASTNode[] {
    this.expect(TokenType.LBrace);
    this.skipNewlines();
    const body: ASTNode[] = [];
    while (!this.check(TokenType.RBrace) && !this.check(TokenType.EOF)) {
      this.skipNewlines();
      if (this.check(TokenType.RBrace) || this.check(TokenType.EOF)) break;
      const stmt = this.parseStatement();
      if (stmt) body.push(stmt);
    }
    this.expect(TokenType.RBrace);
    return body;
  }

  private parseStatement(): ASTNode | null {
    const token = this.current();

    switch (token.type) {
      case TokenType.Motor:
        return this.parseMotorCall();
      case TokenType.Sensor:
        return this.parseSensorRead();
      case TokenType.Wait:
        return this.parseWaitCall();
      case TokenType.Print:
        return this.parsePrintCall();
      case TokenType.If:
        return this.parseIfStatement();
      case TokenType.While:
        return this.parseWhileLoop();
      case TokenType.Repeat:
        return this.parseRepeatLoop();
      case TokenType.For:
        return this.parseForLoop();
      case TokenType.Function:
        return this.parseFunctionDef();
      case TokenType.Return:
        return this.parseReturn();
      case TokenType.Identifier:
        // Could be assignment or function call
        return this.parseIdentifierStart();
      default:
        logger.warn("Parser", `Unexpected token: ${token.type}`, {
          line: token.line,
          value: token.value,
        });
        this.advance();
        return null;
    }
  }

  private parseMotorCall(): MotorCallNode {
    const token = this.expect(TokenType.Motor);
    this.expect(TokenType.LParen);

    const motorToken = this.expect(TokenType.Identifier);
    const motor = motorToken.value.toLowerCase();

    this.expect(TokenType.Comma);
    const speed = this.parseExpression();

    let duration: ASTNode | undefined;
    if (this.check(TokenType.Comma)) {
      this.advance();
      duration = this.parseExpression();
    }

    this.expect(TokenType.RParen);
    return {
      type: NodeType.MotorCall,
      motor,
      speed,
      duration,
      line: token.line,
    };
  }

  private parseSensorRead(): ASTNode {
    const token = this.expect(TokenType.Sensor);

    // Function call style: sensor("distance") or sensor(0)
    if (this.check(TokenType.LParen)) {
      this.advance();

      if (this.check(TokenType.String)) {
        const sensorToken = this.advance();
        this.expect(TokenType.RParen);
        return {
          type: NodeType.SensorRead,
          sensor: sensorToken.value,
          line: token.line,
        } as SensorReadNode;
      }

      if (this.check(TokenType.Number)) {
        const numToken = this.advance();
        this.expect(TokenType.RParen);
        return {
          type: NodeType.SensorRead,
          sensor: numToken.value,
          line: token.line,
        } as SensorReadNode;
      }

      if (this.check(TokenType.Identifier)) {
        const sensorToken = this.advance();
        this.expect(TokenType.RParen);
        return {
          type: NodeType.SensorRead,
          sensor: sensorToken.value.toLowerCase(),
          line: token.line,
        } as SensorReadNode;
      }

      // Fallback: parse as expression (handles sensor(i) where i is a variable)
      const expr = this.parseExpression();
      this.expect(TokenType.RParen);
      return {
        type: NodeType.SensorRead,
        sensor: expr,
        line: token.line,
      } as unknown as SensorReadNode;
    }

    // Property access style: sensor.distance
    const idToken = this.expect(TokenType.Identifier);
    return {
      type: NodeType.SensorRead,
      sensor: idToken.value.toLowerCase(),
      line: token.line,
    } as SensorReadNode;
  }

  private parseWaitCall(): WaitCallNode {
    const token = this.expect(TokenType.Wait);
    this.expect(TokenType.LParen);
    const duration = this.parseExpression();
    this.expect(TokenType.RParen);
    return {
      type: NodeType.WaitCall,
      duration,
      line: token.line,
    };
  }

  private parsePrintCall(): PrintCallNode {
    const token = this.expect(TokenType.Print);
    this.expect(TokenType.LParen);
    const expression = this.parseExpression();
    this.expect(TokenType.RParen);
    return {
      type: NodeType.PrintCall,
      expression,
      line: token.line,
    };
  }

  private parseIfStatement(): IfStatementNode {
    const token = this.expect(TokenType.If);
    const condition = this.parseExpression();
    const consequent = this.parseBlock();

    let alternate: ASTNode[] | undefined;
    if (this.check(TokenType.Else)) {
      this.advance();
      if (this.check(TokenType.If)) {
        // else if: parse nested if as single-element alternate
        alternate = [this.parseIfStatement()];
      } else {
        alternate = this.parseBlock();
      }
    }

    return {
      type: NodeType.IfStatement,
      condition,
      consequent,
      alternate,
      line: token.line,
    };
  }

  private parseWhileLoop(): WhileLoopNode {
    const token = this.expect(TokenType.While);
    const condition = this.parseExpression();
    const body = this.parseBlock();
    return {
      type: NodeType.WhileLoop,
      condition,
      body,
      line: token.line,
    };
  }

  private parseRepeatLoop(): RepeatLoopNode {
    const token = this.expect(TokenType.Repeat);
    const count = this.parseExpression();
    const body = this.parseBlock();
    return {
      type: NodeType.RepeatLoop,
      count,
      body,
      line: token.line,
    };
  }

  private parseForLoop(): ForLoopNode {
    const token = this.expect(TokenType.For);
    this.expect(TokenType.LParen);

    // Init: identifier = expression
    const initName = this.expect(TokenType.Identifier);
    this.expect(TokenType.Assign);
    const initValue = this.parseExpression();
    const init: AssignmentNode = {
      type: NodeType.Assignment,
      name: initName.value,
      value: initValue,
      line: initName.line,
    };
    this.expect(TokenType.Semicolon);

    // Condition: expression
    const condition = this.parseExpression();
    this.expect(TokenType.Semicolon);

    // Increment: identifier = expression
    const incrName = this.expect(TokenType.Identifier);
    this.expect(TokenType.Assign);
    const incrValue = this.parseExpression();
    const increment: AssignmentNode = {
      type: NodeType.Assignment,
      name: incrName.value,
      value: incrValue,
      line: incrName.line,
    };

    this.expect(TokenType.RParen);
    const body = this.parseBlock();

    return {
      type: NodeType.ForLoop,
      init,
      condition,
      increment,
      body,
      line: token.line,
    };
  }

  private parseFunctionDef(): FunctionDefNode {
    const token = this.expect(TokenType.Function);
    const nameToken = this.expect(TokenType.Identifier);

    this.expect(TokenType.LParen);
    const params: string[] = [];
    while (!this.check(TokenType.RParen)) {
      const paramToken = this.expect(TokenType.Identifier);
      params.push(paramToken.value);
      if (this.check(TokenType.Comma)) this.advance();
    }
    this.expect(TokenType.RParen);

    const body = this.parseBlock();
    return {
      type: NodeType.FunctionDef,
      name: nameToken.value,
      params,
      body,
      line: token.line,
    };
  }

  private parseReturn(): ReturnStatementNode {
    const token = this.expect(TokenType.Return);
    let value: ASTNode | undefined;

    if (
      !this.check(TokenType.Newline) &&
      !this.check(TokenType.EOF) &&
      !this.check(TokenType.RBrace)
    ) {
      value = this.parseExpression();
    }

    return {
      type: NodeType.ReturnStatement,
      value,
      line: token.line,
    };
  }

  private parseIdentifierStart(): ASTNode {
    const nameToken = this.expect(TokenType.Identifier);

    // Assignment: identifier = expression
    if (this.check(TokenType.Assign)) {
      this.advance();
      const value = this.parseExpression();
      return {
        type: NodeType.Assignment,
        name: nameToken.value,
        value,
        line: nameToken.line,
      } as AssignmentNode;
    }

    // Function call: identifier(args)
    if (this.check(TokenType.LParen)) {
      this.advance();
      const args: ASTNode[] = [];
      while (!this.check(TokenType.RParen)) {
        args.push(this.parseExpression());
        if (this.check(TokenType.Comma)) this.advance();
      }
      this.expect(TokenType.RParen);
      return {
        type: NodeType.FunctionCall,
        name: nameToken.value,
        args,
        line: nameToken.line,
      } as FunctionCallNode;
    }

    // Just an identifier (used in expressions)
    return {
      type: NodeType.Identifier,
      name: nameToken.value,
      line: nameToken.line,
    } as IdentifierNode;
  }

  // Expression parsing with precedence climbing
  private parseExpression(): ASTNode {
    return this.parseOr();
  }

  private parseOr(): ASTNode {
    let left = this.parseAnd();

    while (this.check(TokenType.Or)) {
      const op = this.current();
      this.advance();
      const right = this.parseAnd();
      left = {
        type: NodeType.BinaryExpression,
        operator: "or",
        left,
        right,
        line: op.line,
      } as BinaryExpressionNode;
    }

    return left;
  }

  private parseAnd(): ASTNode {
    let left = this.parseEquality();

    while (this.check(TokenType.And)) {
      const op = this.current();
      this.advance();
      const right = this.parseEquality();
      left = {
        type: NodeType.BinaryExpression,
        operator: "and",
        left,
        right,
        line: op.line,
      } as BinaryExpressionNode;
    }

    return left;
  }

  private parseEquality(): ASTNode {
    let left = this.parseComparison();

    while (this.check(TokenType.Equal) || this.check(TokenType.NotEqual)) {
      const op = this.current();
      this.advance();
      const right = this.parseComparison();
      left = {
        type: NodeType.BinaryExpression,
        operator: op.value,
        left,
        right,
        line: op.line,
      } as BinaryExpressionNode;
    }

    return left;
  }

  private parseComparison(): ASTNode {
    let left = this.parseAdditive();

    while (
      this.check(TokenType.Less) ||
      this.check(TokenType.Greater) ||
      this.check(TokenType.LessEqual) ||
      this.check(TokenType.GreaterEqual)
    ) {
      const op = this.current();
      this.advance();
      const right = this.parseAdditive();
      left = {
        type: NodeType.BinaryExpression,
        operator: op.value,
        left,
        right,
        line: op.line,
      } as BinaryExpressionNode;
    }

    return left;
  }

  private parseAdditive(): ASTNode {
    let left = this.parseMultiplicative();

    while (this.check(TokenType.Plus) || this.check(TokenType.Minus)) {
      const op = this.current();
      this.advance();
      const right = this.parseMultiplicative();
      left = {
        type: NodeType.BinaryExpression,
        operator: op.value,
        left,
        right,
        line: op.line,
      } as BinaryExpressionNode;
    }

    return left;
  }

  private parseMultiplicative(): ASTNode {
    let left = this.parseUnary();

    while (this.check(TokenType.Multiply) || this.check(TokenType.Divide)) {
      const op = this.current();
      this.advance();
      const right = this.parseUnary();
      left = {
        type: NodeType.BinaryExpression,
        operator: op.value,
        left,
        right,
        line: op.line,
      } as BinaryExpressionNode;
    }

    return left;
  }

  private parseUnary(): ASTNode {
    if (this.check(TokenType.Not) || this.check(TokenType.Minus)) {
      const op = this.current();
      this.advance();
      const operand = this.parseUnary();
      return {
        type: NodeType.UnaryExpression,
        operator: op.value,
        operand,
        line: op.line,
      } as UnaryExpressionNode;
    }

    return this.parsePrimary();
  }

  private parsePrimary(): ASTNode {
    const token = this.current();

    if (token.type === TokenType.Number) {
      this.advance();
      return {
        type: NodeType.NumberLiteral,
        value: parseFloat(token.value),
        line: token.line,
      } as NumberLiteralNode;
    }

    if (token.type === TokenType.String) {
      this.advance();
      return {
        type: NodeType.StringLiteral,
        value: token.value,
        line: token.line,
      } as StringLiteralNode;
    }

    if (token.type === TokenType.True || token.type === TokenType.False) {
      this.advance();
      return {
        type: NodeType.BooleanLiteral,
        value: token.type === TokenType.True,
        line: token.line,
      } as BooleanLiteralNode;
    }

    if (token.type === TokenType.Sensor) {
      return this.parseSensorRead();
    }

    if (token.type === TokenType.Identifier) {
      this.advance();

      // Function call
      if (this.check(TokenType.LParen)) {
        this.advance();
        const args: ASTNode[] = [];
        while (!this.check(TokenType.RParen)) {
          args.push(this.parseExpression());
          if (this.check(TokenType.Comma)) this.advance();
        }
        this.expect(TokenType.RParen);
        return {
          type: NodeType.FunctionCall,
          name: token.value,
          args,
          line: token.line,
        } as FunctionCallNode;
      }

      return {
        type: NodeType.Identifier,
        name: token.value,
        line: token.line,
      } as IdentifierNode;
    }

    if (token.type === TokenType.LParen) {
      this.advance();
      const expr = this.parseExpression();
      this.expect(TokenType.RParen);
      return expr;
    }

    logger.warn("Parser", `Unexpected token in expression: ${token.type}`, {
      line: token.line,
      value: token.value,
    });
    this.advance();
    return {
      type: NodeType.NumberLiteral,
      value: 0,
      line: token.line,
    } as NumberLiteralNode;
  }

  private current(): Token {
    return this.tokens[this.position];
  }

  private advance(): Token {
    const token = this.tokens[this.position];
    this.position++;
    return token;
  }

  private check(type: TokenType): boolean {
    return this.current()?.type === type;
  }

  private expect(type: TokenType): Token {
    const token = this.current();
    if (token.type !== type) {
      const msg = `Expected ${type}, got ${token.type} ('${token.value}') at line ${token.line}`;
      logger.error("Parser", msg);
      throw new Error(msg);
    }
    return this.advance();
  }

  private skipNewlines(): void {
    while (this.check(TokenType.Newline)) {
      this.advance();
    }
  }
}
