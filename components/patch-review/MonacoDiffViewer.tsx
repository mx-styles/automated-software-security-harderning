"use client";

import { DiffEditor } from "@monaco-editor/react";

interface MonacoDiffViewerProps {
  originalContent: string;
  modifiedContent: string;
  filePath: string;
  language?: string;
  line?: number;
}

export function MonacoDiffViewer({
  originalContent,
  modifiedContent,
  filePath,
  language = "plaintext",
  line,
}: MonacoDiffViewerProps) {
  function handleEditorDidMount(editor: any) {
    if (line) {
      editor.getModifiedEditor().revealLineInCenter(line);
    }
  }

  return (
    <div className="w-full h-full">
      <DiffEditor
        height="100%"
        language={language}
        original={originalContent}
        modified={modifiedContent}
        theme="vs-dark"
        onMount={handleEditorDidMount}
        options={{
          readOnly: true,
          minimap: { enabled: false },
          fontSize: 12,
          lineNumbers: "on",
          scrollBeyondLastLine: false,
          wordWrap: "on",
          lineHeight: 20,
          padding: { top: 8, bottom: 8 },
          renderLineHighlight: "none",
          overviewRulerLanes: 0,
          hideCursorInOverviewRuler: true,
          overviewRulerBorder: false,
          folding: false,
          glyphMargin: false,
          lineDecorationsWidth: 4,
          renderSideBySide: false,
          diffCodeLens: false,
          enableSplitViewResizing: false,
          originalEditable: false,
          renderIndicators: false,
        }}
        loading={
          <div className="flex items-center justify-center h-full text-on-surface-variant font-mono text-xs">
            Loading diff editor...
          </div>
        }
      />
    </div>
  );
}
