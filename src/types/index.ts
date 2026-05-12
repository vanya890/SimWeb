// ==========================================
// EduRoboSim — Core type definitions
// ==========================================

/** Supported level object types */
export enum ObjectType {
  Floor = "floor",
  Wall = "wall",
  Ramp = "ramp",
  Bump = "bump",
  Trigger = "trigger",
  Start = "start",
  Line = "line",
}

/** 3D position */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3D size */
export interface Size3 {
  width: number;
  height: number;
  depth: number;
}

/** A single object in a level */
export interface LevelObject {
  id: string;
  type: ObjectType;
  position: Vec3;
  size: Size3;
  rotation: Vec3;
  color?: string;
  triggerAction?: string;
  requiredStationaryTime?: number;
}

/** Robot start configuration */
export interface RobotConfig {
  position: Vec3;
  rotation: number;
}

/** Level constraints (allowed/forbidden commands) */
export interface LevelConstraints {
  allowedCommands?: string[];
  forbiddenCommands?: string[];
}

/** Level definition (YAML schema) */
export interface Level {
  id: string;
  name: string;
  description: string;
  instructionFile?: string;
  robot: RobotConfig;
  objects: LevelObject[];
  winCondition?: WinCondition;
  constraints?: LevelConstraints;
  instructionMarkdown?: string;
}

/** How the player wins the level */
export interface WinCondition {
  type: "reach_trigger" | "complete_path";
  triggerId?: string;
}

/** Sensor ring direction labels (code names, CW from forward(-Z): 0°,45°,90°,135°,180°,225°,270°,315°) */
export const SENSOR_LABELS = ["front", "front_left", "left", "back_left", "back", "back_right", "right", "front_right"] as const;

/** Sensor ray start/end points for visualization (3D) */
export interface SensorRay {
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  distance: number;
}

/** Robot sensor readings */
export interface SensorData {
  distance: number;        // front sensor distance (backward compat = sensorDistances[0])
  encoder: number;         // backward compat = (leftEncoder + rightEncoder) / 2
  leftEncoder: number;     // left wheel total rotations (1 unit = 1 full rotation)
  rightEncoder: number;    // right wheel total rotations (1 unit = 1 full rotation)
  gyro: number;            // gyroscope angle in degrees
  sensorDistances: number[]; // all 8 sensor distances [front, FR, right, BR, back, BL, left, FL]
  sensorRays: SensorRay[]; // start/end points for each sensor ray
  lineLeft: number;        // brightness under left hood sensor
  lineRight: number;       // brightness under right hood sensor
}

/** Motor command */
export interface MotorCommand {
  motor: "left" | "right" | "both";
  speed: number; // -1.0 to 1.0
  duration?: number; // seconds, optional for continuous
}

/** EduScript token types */
export enum TokenType {
  // Literals
  Number = "NUMBER",
  String = "STRING",
  Identifier = "IDENTIFIER",

  // Keywords
  Motor = "MOTOR",
  Sensor = "SENSOR",
  Wait = "WAIT",
  If = "IF",
  Else = "ELSE",
  While = "WHILE",
  For = "FOR",
  Repeat = "REPEAT",
  Function = "FUNCTION",
  Return = "RETURN",
  True = "TRUE",
  False = "FALSE",
  Print = "PRINT",

  // Operators
  Plus = "PLUS",
  Minus = "MINUS",
  Multiply = "MULTIPLY",
  Divide = "DIVIDE",
  Assign = "ASSIGN",
  Equal = "EQUAL",
  NotEqual = "NOT_EQUAL",
  Less = "LESS",
  Greater = "GREATER",
  LessEqual = "LESS_EQUAL",
  GreaterEqual = "GREATER_EQUAL",
  And = "AND",
  Or = "OR",
  Not = "NOT",

  // Delimiters
  LParen = "LPAREN",
  RParen = "RPAREN",
  LBrace = "LBRACE",
  RBrace = "RBRACE",
  Comma = "COMMA",
  Semicolon = "SEMICOLON",
  Newline = "NEWLINE",
  EOF = "EOF",
}

/** Token */
export interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
}

/** AST node types */
export enum NodeType {
  Program = "Program",
  ExpressionStatement = "ExpressionStatement",
  MotorCall = "MotorCall",
  SensorRead = "SensorRead",
  WaitCall = "WaitCall",
  PrintCall = "PrintCall",
  IfStatement = "IfStatement",
  WhileLoop = "WhileLoop",
  ForLoop = "ForLoop",
  RepeatLoop = "RepeatLoop",
  FunctionDef = "FunctionDef",
  FunctionCall = "FunctionCall",
  ReturnStatement = "ReturnStatement",
  Assignment = "Assignment",
  BinaryExpression = "BinaryExpression",
  UnaryExpression = "UnaryExpression",
  Identifier = "Identifier",
  NumberLiteral = "NumberLiteral",
  StringLiteral = "StringLiteral",
  BooleanLiteral = "BooleanLiteral",
}

/** AST Node base */
export interface ASTNode {
  type: NodeType;
  line: number;
}

export interface ProgramNode extends ASTNode {
  type: NodeType.Program;
  body: ASTNode[];
}

export interface MotorCallNode extends ASTNode {
  type: NodeType.MotorCall;
  motor: string;
  speed: ASTNode;
  duration?: ASTNode;
}

export interface SensorReadNode extends ASTNode {
  type: NodeType.SensorRead;
  sensor: string | ASTNode;
}

export interface WaitCallNode extends ASTNode {
  type: NodeType.WaitCall;
  duration: ASTNode;
}

export interface PrintCallNode extends ASTNode {
  type: NodeType.PrintCall;
  expression: ASTNode;
}

export interface IfStatementNode extends ASTNode {
  type: NodeType.IfStatement;
  condition: ASTNode;
  consequent: ASTNode[];
  alternate?: ASTNode[];
}

export interface WhileLoopNode extends ASTNode {
  type: NodeType.WhileLoop;
  condition: ASTNode;
  body: ASTNode[];
}

export interface RepeatLoopNode extends ASTNode {
  type: NodeType.RepeatLoop;
  count: ASTNode;
  body: ASTNode[];
}

export interface ForLoopNode extends ASTNode {
  type: NodeType.ForLoop;
  init: ASTNode;
  condition: ASTNode;
  increment: ASTNode;
  body: ASTNode[];
}

export interface FunctionDefNode extends ASTNode {
  type: NodeType.FunctionDef;
  name: string;
  params: string[];
  body: ASTNode[];
}

export interface FunctionCallNode extends ASTNode {
  type: NodeType.FunctionCall;
  name: string;
  args: ASTNode[];
}

export interface ReturnStatementNode extends ASTNode {
  type: NodeType.ReturnStatement;
  value?: ASTNode;
}

export interface AssignmentNode extends ASTNode {
  type: NodeType.Assignment;
  name: string;
  value: ASTNode;
}

export interface BinaryExpressionNode extends ASTNode {
  type: NodeType.BinaryExpression;
  operator: string;
  left: ASTNode;
  right: ASTNode;
}

export interface UnaryExpressionNode extends ASTNode {
  type: NodeType.UnaryExpression;
  operator: string;
  operand: ASTNode;
}

export interface IdentifierNode extends ASTNode {
  type: NodeType.Identifier;
  name: string;
}

export interface NumberLiteralNode extends ASTNode {
  type: NodeType.NumberLiteral;
  value: number;
}

export interface StringLiteralNode extends ASTNode {
  type: NodeType.StringLiteral;
  value: string;
}

export interface BooleanLiteralNode extends ASTNode {
  type: NodeType.BooleanLiteral;
  value: boolean;
}

/** Interpreter execution result */
export interface ExecutionResult {
  success: boolean;
  output: string[];
  error?: string;
  errorLine?: number;
  /** Set to true when user explicitly stops execution (not a crash) */
  stoppedByUser?: boolean;
}

/** Robot API exposed to scripts */
export interface RobotAPI {
  setMotorSpeed(motor: string, speed: number): void;
  getSensor(sensor: string): number;
  wait(ms: number): Promise<void>;
  isRunning(): boolean;
}

/** Game state */
export interface GameState {
  currentLevel: Level | null;
  isRunning: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  robotPosition: Vec3;
  robotRotation: number;
  sensorData: SensorData;
  consoleOutput: string[];
  editorCode: string;
}

/** 3D Triangle */
export interface Triangle {
  v0: Vec3;
  v1: Vec3;
  v2: Vec3;
}

/** Collision obstacle for 3D physics */
export interface CollisionObstacle {
  id: string;
  type?: ObjectType;
  x: number;
  y: number;
  z: number;
  halfSizeX: number;
  halfSizeY: number;
  halfSizeZ: number;
  rotationY: number;
  triangles?: Triangle[];
  color?: string;
}

/** Trigger zone (circular in XZ) */
export interface TriggerZone {
  id: string;
  x: number;
  z: number;
  radius: number;
  triggerAction?: string;
  requiredStationaryTime?: number;
}

/** Robot model type */
export type RobotType = "square" | "round";
