// ==========================================
// EduRoboSim — Code Editor Component
// ==========================================

import { useCallback, useRef } from "react";
import Editor, { type OnMount, loader } from "@monaco-editor/react";
import { useGameStore } from "../store/gameStore";
import { logger } from "../utils/logger";

// IMPORTANT: Configure Monaco BEFORE any Editor component is rendered.
// @monaco-editor/react starts loading Monaco immediately when the <Editor>
// component mounts. If we configure in a useEffect, it's too late — the
// loader may have already tried to fetch from CDN.
//
// In production (Tauri build), files are served from dist/monaco-editor/vs/
// (copied from public/). The leading "/" makes the path absolute from site root.
loader.config({
  paths: {
    vs: "/monaco-editor/vs",
  },
});

// EduScript language definition for Monaco
const EDUSCRIPT_LANGUAGE_ID = "eduscript";

function registerEduScriptLanguage(monaco: typeof import("monaco-editor")) {
  // Check if already registered
  const languages = monaco.languages.getLanguages();
  if (languages.some((l) => l.id === EDUSCRIPT_LANGUAGE_ID)) return;

  monaco.languages.register({ id: EDUSCRIPT_LANGUAGE_ID });

  monaco.languages.setMonarchTokensProvider(EDUSCRIPT_LANGUAGE_ID, {
    tokenizer: {
      root: [
        // Keywords
        [/\b(motor|sensor|wait|if|else|while|for|repeat|function|return|print|and|or|not|true|false)\b/, "keyword"],

        // Numbers
        [/\b\d+(\.\d+)?\b/, "number"],
        [/-\d+(\.\d+)?\b/, "number"],

        // Strings
        [/"([^"\\]|\\.)*"/, "string"],
        [/'([^'\\]|\\.)*'/, "string"],

        // Comments
        [/#.*$/, "comment"],

        // Identifiers
        [/[a-zA-Z_]\w*/, "identifier"],

        // Operators
        [/[+\-*/]/, "operator"],
        [/==|!=|<=|>=|<|>/, "operator"],
        [/=/, "operator"],

        // Delimiters
        [/[(){}]/, "delimiter"],
        [/[,;]/, "delimiter"],
      ],
    },
  });

  monaco.languages.setLanguageConfiguration(EDUSCRIPT_LANGUAGE_ID, {
    comments: { lineComment: "#" },
    brackets: [["(", ")"], ["{", "}"]],
    autoClosingPairs: [
      { open: "(", close: ")" },
      { open: "{", close: "}" },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
  });

  // Completion provider
  monaco.languages.registerCompletionItemProvider(EDUSCRIPT_LANGUAGE_ID, {
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };

      const suggestions = [
        {
          label: "motor",
          kind: monaco.languages.CompletionItemKind.Function,
          insertText: "motor(${1:both}, ${2:0.5})",
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Управление мотором: motor(motor_name, speed)",
          range,
        },
        {
          label: "wait",
          kind: monaco.languages.CompletionItemKind.Function,
          insertText: "wait(${1:1})",
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Ожидание в секундах: wait(seconds)",
          range,
        },
        {
          label: "sensor",
          kind: monaco.languages.CompletionItemKind.Function,
          insertText: 'sensor("${1|front,front_right,right,back_right,back,back_left,left,front_left,left_encoder,right_encoder,gyro|}")',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Чтение сенсора: sensor(name) или sensor(0-7). 0=front CW",
          range,
        },
        {
          label: "print",
          kind: monaco.languages.CompletionItemKind.Function,
          insertText: 'print(${1:"text"})',
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Вывод в консоль: print(value)",
          range,
        },
        {
          label: "if",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "if (${1:condition}) {\n\t${2}\n}",
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Условный оператор: if (condition) { ... }",
          range,
        },
        {
          label: "else",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "} else {\n\t${1}\n}",
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Блок else",
          range,
        },
        {
          label: "while",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "while (${1:condition}) {\n\t${2}\n}",
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Цикл while: while (condition) { ... }",
          range,
        },
        {
          label: "for",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "for (${1:i} = ${2:0}; ${1:i} < ${3:10}; ${1:i} = ${1:i} + 1) {\n\t${4}\n}",
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Цикл for: for (init; condition; increment) { ... }",
          range,
        },
        {
          label: "repeat",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "repeat ${1:5} {\n\t${2}\n}",
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Цикл repeat N раз: repeat n { ... }",
          range,
        },
        {
          label: "function",
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: "function ${1:name}(${2:params}) {\n\t${3}\n}",
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          documentation: "Определение функции: function name(params) { ... }",
          range,
        },
      ];

      return { suggestions };
    },
  });
}

export function CodeEditor() {
  const { editorCode, setEditorCode } = useGameStore();
  const editorRef = useRef<import("monaco-editor").editor.IStandaloneCodeEditor | null>(null);

  const handleMount: OnMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    registerEduScriptLanguage(monaco);
    editor.updateOptions({
      fontSize: 14,
      minimap: { enabled: false },
      lineNumbers: "on",
      scrollBeyondLastLine: false,
      automaticLayout: true,
    });
    logger.info("CodeEditor", "Editor mounted with EduScript support");
  }, []);

  const handleChange = useCallback(
    (value: string | undefined) => {
      if (value !== undefined) {
        setEditorCode(value);
      }
    },
    [setEditorCode]
  );

  return (
    <div style={{ width: "100%", height: "100%", overflow: "hidden" }}>
      <Editor
        height="100%"
        language={EDUSCRIPT_LANGUAGE_ID}
        theme="vs-dark"
        value={editorCode}
        onChange={handleChange}
        onMount={handleMount}
        loading={
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", backgroundColor: "#1e1e1e", color: "#8b949e" }}>
            Загрузка редактора...
          </div>
        }
        options={{
          wordWrap: "on",
          tabSize: 2,
        }}
      />
    </div>
  );
}
