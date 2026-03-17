// ==========================================
// EduRoboSim — Structured logger
// ==========================================

export enum LogLevel {
  Debug = 0,
  Info = 1,
  Warn = 2,
  Error = 3,
}

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  module: string;
  message: string;
  context?: Record<string, unknown>;
}

class Logger {
  private minLevel: LogLevel = LogLevel.Debug;
  private logs: LogEntry[] = [];
  private maxLogs = 1000;

  setLevel(level: LogLevel): void {
    this.minLevel = level;
  }

  private log(level: LogLevel, module: string, message: string, context?: Record<string, unknown>): void {
    if (level < this.minLevel) return;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      module,
      message,
      context,
    };

    this.logs.push(entry);
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(-this.maxLogs);
    }

    const levelNames = ["DEBUG", "INFO", "WARN", "ERROR"];
    const prefix = `[${entry.timestamp}] [${levelNames[level]}] [${module}]`;

    if (level >= LogLevel.Error) {
      console.error(prefix, message, context ?? "");
    } else if (level >= LogLevel.Warn) {
      console.warn(prefix, message, context ?? "");
    } else {
      console.log(prefix, message, context ?? "");
    }
  }

  debug(module: string, message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.Debug, module, message, context);
  }

  info(module: string, message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.Info, module, message, context);
  }

  warn(module: string, message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.Warn, module, message, context);
  }

  error(module: string, message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.Error, module, message, context);
  }

  getLogs(): LogEntry[] {
    return [...this.logs];
  }

  clear(): void {
    this.logs = [];
  }
}

export const logger = new Logger();
