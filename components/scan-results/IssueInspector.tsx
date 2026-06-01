"use client";

import { useEffect, useState } from "react";
import Editor, { loader } from "@monaco-editor/react";

loader.config({ paths: { vs: "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs" } });

interface Issue {
  id: string;
  title: string;
  severity: "critical" | "warning";
  cwe: string;
  description: string;
  location: string | null;
  filePath?: string | null;
  line?: number | null;
  isActive: boolean;
}

interface IssueInspectorProps {
  issue: Issue;
}

export function IssueInspector({ issue }: IssueInspectorProps) {
  const [fileText, setFileText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!issue?.filePath) {
      return;
    }

    let cancelled = false;

    async function fetchFile() {
      setLoading(true);
      setFileText(null);
      setError(null);

      try {
        const res = await fetch(`/api/file/content?path=${encodeURIComponent(issue.filePath ?? "")}`);

        if (!res.ok) {
          const payload = await res.json().catch(() => ({ error: res.statusText }));
          throw new Error(payload?.error ?? res.statusText);
        }

        const text = await res.text();

        if (!cancelled) {
          setFileText(text);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchFile();

    return () => {
      cancelled = true;
    };
  }, [issue?.filePath]);

  function detectLanguage(filePath: string | null | undefined): string {
    if (!filePath) return "plaintext";
    const ext = filePath.split(".").pop()?.toLowerCase();
    const langMap: Record<string, string> = {
      ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript",
      py: "python", rb: "ruby", java: "java", c: "c", cpp: "cpp", h: "c",
      cs: "csharp", go: "go", rs: "rust", php: "php", swift: "swift",
      kt: "kotlin", scala: "scala", sh: "shell", bash: "shell", yml: "yaml",
      yaml: "yaml", json: "json", xml: "xml", md: "markdown", sql: "sql",
      html: "html", css: "css", scss: "scss", dockerfile: "dockerfile",
      tf: "terraform", vue: "html", svelte: "html",
    };
    return langMap[ext ?? ""] ?? "plaintext";
  }

  function handleEditorDidMount(editor: any, monaco: any) {
    if (issue?.line) {
      editor.revealLineInCenter(issue.line);
      editor.createDecorationsCollection([{
        range: new monaco.Range(issue.line, 1, issue.line, 1),
        options: {
          isWholeLine: true,
          className: "bg-error/20",
          linesDecorationsClassName: "border-l-2 border-error",
        },
      }]);
    }
  }

  return (
    <div className="lg:col-span-5 bg-surface-container border border-outline-variant flex flex-col overflow-hidden">
      {/* Panel Header */}
      <div className="p-3 border-b border-outline-variant bg-surface-container-high shrink-0 flex items-center gap-2">
        <span className="material-symbols-outlined text-outline text-lg">
          manage_search
        </span>
        <span className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase">
          Issue Inspector
        </span>
      </div>

      {/* Inspector Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-6">
        {/* Vulnerable Code Snippet */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-1 h-3 bg-error"></span>
            <span className="font-mono text-xs font-bold tracking-widest text-on-surface-variant uppercase">
              Vulnerable Code Snippet
            </span>
          </div>
          <div className="bg-surface border border-outline-variant font-mono text-xs rounded overflow-hidden">
            {loading && (
              <div className="p-3 text-on-surface-variant">Loading source...</div>
            )}

            {error && (
              <div className="p-3 text-error font-mono text-xs">{error}</div>
            )}

            {fileText && (
              <div className="h-64">
                <Editor
                  height="100%"
                  language={detectLanguage(issue?.filePath)}
                  value={fileText}
                  theme="vs-dark"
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
                    scrollbar: { vertical: "hidden", horizontal: "auto" },
                    folding: false,
                    glyphMargin: false,
                    lineDecorationsWidth: 4,
                  }}
                  onMount={handleEditorDidMount}
                  loading={
                    <div className="p-3 text-on-surface-variant">Loading editor...</div>
                  }
                />
              </div>
            )}
          </div>
        </div>

        {/* AI Suggested Fix Block */}
        <div className="border border-secondary/40 bg-secondary/5 rounded relative">
          <div className="absolute -translate-y-1/2 bg-surface-container px-2 flex items-center gap-1 text-secondary border border-secondary/40 rounded text-xs font-bold mx-3">
            <span className="material-symbols-outlined text-sm">
              auto_awesome
            </span>
            AI PATCH PROPOSAL
          </div>
          <div className="p-3 pt-6">
            <p className="text-sm text-on-surface-variant mb-4">
              Replace unbounded copy{" "}
              <span className="font-mono bg-surface px-1 border border-outline-variant rounded text-xs">
                strcpy
              </span>{" "}
              with length-checked{" "}
              <span className="font-mono bg-surface px-1 border border-outline-variant rounded text-xs">
                strncpy
              </span>{" "}
              to strictly enforce buffer boundaries and prevent memory
              corruption.
            </p>
            {issue.location && (
              <p className="font-mono text-xs text-sky-300 mb-4">
                {issue.location}
              </p>
            )}
            <div className="bg-surface border border-secondary/30 font-mono text-xs overflow-x-hidden rounded">
              <div className="flex">
                {/* Line Numbers */}
                <div className="bg-surface-variant border-r border-outline-variant flex flex-col items-end pr-2 py-2 text-outline select-none space-y-1 w-8 shrink-0">
                  <span>42</span>
                  <span>43</span>
                  <span>44</span>
                  <span>45</span>
                  <span>46</span>
                </div>
                {/* Code */}
                <div className="py-2 w-full min-w-0 space-y-1 text-on-surface-variant">
                  <div className="px-3 whitespace-pre-wrap break-words">void authenticate_user(char *input) {"{}"}</div>
                  <div className="px-3 whitespace-pre-wrap break-words">    char buffer[256];</div>
                  <div className="px-3 whitespace-pre-wrap break-words bg-secondary/10 text-secondary border-l-2 border-secondary">
                    <span className="text-secondary/50 line-through mr-2">
                      strcpy(buffer, input);
                    </span>
                  </div>
                  <div className="px-3 whitespace-pre-wrap break-words bg-secondary/20 text-secondary border-l-2 border-secondary font-bold">
                    strncpy(buffer, input, sizeof(buffer) - 1);
                  </div>
                  <div className="px-3 whitespace-pre-wrap break-words bg-secondary/20 text-secondary border-l-2 border-secondary font-bold">
                    buffer[sizeof(buffer) - 1] = &apos;\0&apos;;
                  </div>
                  <div className="px-3 whitespace-pre-wrap break-words">{"}"}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="p-3 border-t border-outline-variant bg-surface-container-high flex justify-end gap-3 shrink-0">
        <button className="border border-outline-variant text-on-surface px-4 py-2 hover:bg-surface-variant font-mono text-xs font-bold uppercase transition-colors rounded flex items-center gap-2">
          <span className="material-symbols-outlined text-lg">close</span>
          DISMISS
        </button>
        <button className="bg-secondary text-on-secondary px-4 py-2 font-mono text-xs font-bold uppercase hover:bg-secondary-fixed transition-colors flex items-center gap-2 rounded shadow-[inset_0_0_8px_rgba(0,0,0,0.2)]">
          <span className="material-symbols-outlined text-lg">build</span>
          APPLY PATCH
        </button>
      </div>
    </div>
  );
}
