// ==========================================
// EduRoboSim — EduScript Lexer
// ==========================================

import { TokenType, type Token } from "../types";
import { logger } from "../utils/logger";

const KEYWORDS: Record<string, TokenType> = {
  motor: TokenType.Motor,
  sensor: TokenType.Sensor,
  wait: TokenType.Wait,
  if: TokenType.If,
  else: TokenType.Else,
  while: TokenType.While,
  for: TokenType.For,
  repeat: TokenType.Repeat,
  function: TokenType.Function,
  return: TokenType.Return,
  true: TokenType.True,
  false: TokenType.False,
  print: TokenType.Print,
  and: TokenType.And,
  or: TokenType.Or,
  not: TokenType.Not,
};

export class Lexer {
  private source: string;
  private position: number = 0;
  private line: number = 1;
  private column: number = 1;
  private tokens: Token[] = [];

  constructor(source: string) {
    this.source = source;
    logger.debug("Lexer", "Created lexer", { sourceLength: source.length });
  }

  tokenize(): Token[] {
    logger.info("Lexer", "Starting tokenization");
    this.tokens = [];
    this.position = 0;
    this.line = 1;
    this.column = 1;

    while (this.position < this.source.length) {
      this.skipWhitespace();

      if (this.position >= this.source.length) break;

      const ch = this.source[this.position];

      // Comments
      if (ch === "#") {
        this.skipComment();
        continue;
      }

      // Newlines
      if (ch === "\n") {
        this.emitToken(TokenType.Newline, "\n");
        this.position++;
        this.line++;
        this.column = 1;
        continue;
      }

      if (ch === "\r") {
        this.position++;
        if (this.source[this.position] === "\n") {
          this.position++;
        }
        this.emitToken(TokenType.Newline, "\n");
        this.line++;
        this.column = 1;
        continue;
      }

      // Numbers
      if (this.isDigit(ch) || (ch === "-" && this.isDigit(this.peek()))) {
        this.readNumber();
        continue;
      }

      // Strings
      if (ch === '"' || ch === "'") {
        this.readString(ch);
        continue;
      }

      // Identifiers and keywords
      if (this.isAlpha(ch) || ch === "_") {
        this.readIdentifier();
        continue;
      }

      // Two-character operators
      const twoChar = ch + this.peek();
      if (twoChar === "==") {
        this.emitToken(TokenType.Equal, "==");
        this.advance(2);
        continue;
      }
      if (twoChar === "!=") {
        this.emitToken(TokenType.NotEqual, "!=");
        this.advance(2);
        continue;
      }
      if (twoChar === "<=") {
        this.emitToken(TokenType.LessEqual, "<=");
        this.advance(2);
        continue;
      }
      if (twoChar === ">=") {
        this.emitToken(TokenType.GreaterEqual, ">=");
        this.advance(2);
        continue;
      }

      // Single-character tokens
      switch (ch) {
        case "+":
          this.emitToken(TokenType.Plus, "+");
          this.advance(1);
          break;
        case "-":
          this.emitToken(TokenType.Minus, "-");
          this.advance(1);
          break;
        case "*":
          this.emitToken(TokenType.Multiply, "*");
          this.advance(1);
          break;
        case "/":
          this.emitToken(TokenType.Divide, "/");
          this.advance(1);
          break;
        case "=":
          this.emitToken(TokenType.Assign, "=");
          this.advance(1);
          break;
        case "<":
          this.emitToken(TokenType.Less, "<");
          this.advance(1);
          break;
        case ">":
          this.emitToken(TokenType.Greater, ">");
          this.advance(1);
          break;
        case "(":
          this.emitToken(TokenType.LParen, "(");
          this.advance(1);
          break;
        case ")":
          this.emitToken(TokenType.RParen, ")");
          this.advance(1);
          break;
        case ",":
          this.emitToken(TokenType.Comma, ",");
          this.advance(1);
          break;
        case "{":
          this.emitToken(TokenType.LBrace, "{");
          this.advance(1);
          break;
        case "}":
          this.emitToken(TokenType.RBrace, "}");
          this.advance(1);
          break;
        case ";":
          this.emitToken(TokenType.Semicolon, ";");
          this.advance(1);
          break;
        default:
          logger.warn("Lexer", `Unexpected character: '${ch}'`, {
            line: this.line,
            column: this.column,
          });
          this.advance(1);
      }
    }

    this.emitToken(TokenType.EOF, "");
    logger.info("Lexer", "Tokenization complete", { tokenCount: this.tokens.length });
    return this.tokens;
  }

  private emitToken(type: TokenType, value: string): void {
    this.tokens.push({
      type,
      value,
      line: this.line,
      column: this.column,
    });
  }

  private advance(count: number): void {
    this.position += count;
    this.column += count;
  }

  private peek(): string {
    const pos = this.position + 1;
    return pos < this.source.length ? this.source[pos] : "\0";
  }

  private skipWhitespace(): void {
    while (this.position < this.source.length) {
      const ch = this.source[this.position];
      if (ch === " " || ch === "\t") {
        this.position++;
        this.column++;
      } else {
        break;
      }
    }
  }

  private skipComment(): void {
    while (this.position < this.source.length && this.source[this.position] !== "\n") {
      this.position++;
    }
  }

  private readNumber(): void {
    const start = this.position;
    const startCol = this.column;

    // Handle negative sign
    if (this.source[this.position] === "-") {
      this.position++;
      this.column++;
    }

    while (this.position < this.source.length && this.isDigit(this.source[this.position])) {
      this.position++;
      this.column++;
    }

    // Decimal part
    if (this.position < this.source.length && this.source[this.position] === ".") {
      this.position++;
      this.column++;
      while (this.position < this.source.length && this.isDigit(this.source[this.position])) {
        this.position++;
        this.column++;
      }
    }

    const value = this.source.substring(start, this.position);
    this.tokens.push({
      type: TokenType.Number,
      value,
      line: this.line,
      column: startCol,
    });
  }

  private readString(quote: string): void {
    const startCol = this.column;
    this.position++; // skip opening quote
    this.column++;
    let value = "";

    while (this.position < this.source.length) {
      const ch = this.source[this.position];
      if (ch === quote) {
        this.position++;
        this.column++;
        break;
      }
      if (ch === "\n") {
        logger.warn("Lexer", "Unterminated string literal", { line: this.line });
        break;
      }
      if (ch === "\\") {
        this.position++;
        this.column++;
        const next = this.source[this.position];
        switch (next) {
          case "n": value += "\n"; break;
          case "t": value += "\t"; break;
          case "\\": value += "\\"; break;
          case quote: value += quote; break;
          default: value += next;
        }
      } else {
        value += ch;
      }
      this.position++;
      this.column++;
    }

    this.tokens.push({
      type: TokenType.String,
      value,
      line: this.line,
      column: startCol,
    });
  }

  private readIdentifier(): void {
    const start = this.position;
    const startCol = this.column;

    while (
      this.position < this.source.length &&
      (this.isAlphaNumeric(this.source[this.position]) || this.source[this.position] === "_")
    ) {
      this.position++;
      this.column++;
    }

    const value = this.source.substring(start, this.position);
    const keywordType = KEYWORDS[value.toLowerCase()];
    const type = keywordType ?? TokenType.Identifier;

    this.tokens.push({ type, value, line: this.line, column: startCol });
  }

  private isDigit(ch: string): boolean {
    return ch >= "0" && ch <= "9";
  }

  private isAlpha(ch: string): boolean {
    return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z");
  }

  private isAlphaNumeric(ch: string): boolean {
    return this.isAlpha(ch) || this.isDigit(ch);
  }
}
