"use client";

import { useEffect, useMemo, useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { Header } from "@/components/Header";
import { MonacoDiffViewer } from "@/components/patch-review/MonacoDiffViewer";
import type { WorkspaceScanResult } from "@/lib/scan";

type LoadingState = "idle" | "loading-queue" | "generating" | "ready" | "error";

interface JSONPatchOperation {
  op: "add" | "remove" | "replace" | "move" | "copy" | "test";
  path: string;
  value?: unknown;
  from?: string;
}

interface FileJSONPatches {
  file: string;
  patches: JSONPatchOperation[];
}

interface PatchCard {
  id: string;
  severity: "high" | "medium";
  title: string;
  filePath: string;
  line: number;
  autoPatchable: boolean;
  status: "Generated" | "Approved" | "Rejected" | "Applied" | "Failed";
  confidence: number;
  riskReductionEstimate: number;
  explanation: string;
  checked: boolean;
  expanded: boolean;
  diffId: string;
  jsonPatches: FileJSONPatches[];
  originalContent?: string;
  modifiedContent?: string;
  fileLoadingError?: string;
}

interface QueuePatch {
  id: string;
  title: string;
  severity: "high" | "medium";
  status: "Generated" | "Approved" | "Rejected" | "Applied" | "Failed";
  confidence: number;
  riskReductionEstimate: number;
  explanation: string;
  operations: Array<{
    file: string;
    operation: string;
    replacement?: string;
    oldString?: string;
    newString?: string;
    newPath?: string;
  }>;
  jsonPatches: FileJSONPatches[];
  lineHint?: number;
}

interface PatchQueue {
  queueId: string;
  targetPath: string;
  patches: QueuePatch[];
}

function mapQueueToCards(queue: PatchQueue): PatchCard[] {
  return queue.patches.map((patch, index) => {
    const operation = patch.operations[0];

    return {
      id: patch.id,
      severity: patch.severity,
      title: patch.title,
      filePath: operation?.file ?? "Unknown file",
      line: patch.lineHint ?? 1,
      autoPatchable: patch.operations.length > 0,
      status: patch.status,
      confidence: patch.confidence,
      riskReductionEstimate: patch.riskReductionEstimate,
      explanation: patch.explanation,
      checked: patch.status === "Generated" || patch.status === "Approved",
      expanded: false,
      diffId: `diff-${patch.id}`,
      jsonPatches: patch.jsonPatches && patch.jsonPatches.length > 0
        ? patch.jsonPatches
        : [],
    };
  });
}

function loadStoredPatchQueueId(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  const payload = window.sessionStorage.getItem("latest-patch-queue");

  if (!payload) {
    return null;
  }

  try {
    const parsed = JSON.parse(payload) as { queue?: { queueId?: string } };

    return parsed.queue?.queueId ?? null;
  } catch {
    return null;
  }
}

function loadStoredScanReport(): WorkspaceScanResult | null {
  if (typeof window === "undefined") {
    return null;
  }

  const payload = window.sessionStorage.getItem("latest-scan-result");

  if (!payload) {
    return null;
  }

  try {
    return JSON.parse(payload) as WorkspaceScanResult;
  } catch {
    return null;
  }
}

async function loadFileContent(filePath: string): Promise<string> {
  const response = await fetch(`/api/file/content?path=${encodeURIComponent(filePath)}`);

  if (!response.ok) {
    throw new Error(`Failed to load file: ${response.statusText}`);
  }

  return response.text();
}

function detectLanguage(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() || "";

  const languageMap: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    py: "python",
    java: "java",
    cs: "csharp",
    cpp: "cpp",
    c: "c",
    go: "go",
    rs: "rust",
    rb: "ruby",
    php: "php",
    json: "json",
    yaml: "yaml",
    yml: "yaml",
    xml: "xml",
    html: "html",
    css: "css",
    sql: "sql",
    sh: "shell",
    bash: "shell",
  };

  return languageMap[ext] || "plaintext";
}

function applyOperationsToContent(
  content: string,
  operations: Array<{
    file: string;
    operation: string;
    replacement?: string;
    oldString?: string;
    newString?: string;
  }>
): string {
  let modified = content;

  for (const op of operations) {
    if (op.oldString && op.newString) {
      if (modified.includes(op.oldString)) {
        modified = modified.replace(op.oldString, op.newString);
      }
    } else if (op.operation === "create" && op.replacement) {
      modified = op.replacement;
    }
  }

  return modified;
}

function SkeletonCard() {
  return (
    <div className="bg-surface-container border border-outline-variant animate-pulse">
      <div className="p-panel-padding flex items-start gap-4">
        <div className="pt-1 h-4 w-4 bg-outline-variant/30 rounded" />
        <div className="flex-1 space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-4 w-14 bg-outline-variant/30 rounded" />
            <div className="h-4 w-48 bg-outline-variant/20 rounded" />
            <div className="h-4 w-20 bg-outline-variant/20 rounded" />
          </div>
          <div className="h-3 w-64 bg-outline-variant/20 rounded" />
          <div className="flex gap-4">
            <div className="h-3 w-28 bg-outline-variant/20 rounded" />
            <div className="h-3 w-32 bg-outline-variant/20 rounded" />
          </div>
          <div className="h-3 w-full bg-outline-variant/10 rounded" />
        </div>
      </div>
    </div>
  );
}

function LoadingSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-unit">
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonCard key={`skeleton-${index}`} />
      ))}
    </div>
  );
}

function GeneratingOverlay({ count, total }: { count: number; total?: number }) {
  return (
    <div className="bg-surface-container border border-outline-variant p-panel-padding">
      <div className="flex items-center gap-3 mb-3">
        <span className="inline-block w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="font-mono text-xs font-bold tracking-widest text-primary uppercase">
          GENERATING PATCHES...
        </span>
        <span className="font-data-mono text-data-mono text-on-surface-variant ml-auto">
          {count} generated
          {total ? ` / ${total}` : ""}
        </span>
      </div>
      <div className="w-full h-1.5 bg-outline-variant/30 rounded-full overflow-hidden">
        <div
          className="h-full bg-primary transition-all duration-300 ease-out rounded-full"
          style={{
            width: total ? `${Math.min(100, (count / total) * 100)}%` : `${Math.min(90, count * 15)}%`,
          }}
        />
      </div>
    </div>
  );
}

function streamGeneratePatches(
  scanResult: WorkspaceScanResult,
  onPatch: (patch: PatchCard) => void,
  onProgress: (count: number) => void,
  onDone: (queueId: string) => void,
  onError: (error: string) => void,
  signal?: AbortSignal
) {
  let patchCount = 0;

  fetch("/api/patch/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scanResult,
      projectPath: scanResult.targetPath,
    }),
    signal,
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Patch generation failed (${response.status})`);
      }

      const reader = response.body?.getReader();

      if (!reader) {
        throw new Error("Patch stream is unavailable");
      }

      const decoder = new TextDecoder();
      let buffered = "";

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        buffered += decoder.decode(value, { stream: true });
        const lines = buffered.split(/\r?\n/);
        buffered = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) {
            continue;
          }

          const event = JSON.parse(line) as
            | { type: "patch"; patch: QueuePatch }
            | { type: "done"; queueId: string; patchCount: number }
            | { type: "error"; error: string };

          if (event.type === "patch") {
            patchCount++;
            const cards = mapQueueToCards({ queueId: "", targetPath: scanResult.targetPath, patches: [event.patch] });

            if (cards.length > 0) {
              onPatch({ ...cards[0], checked: true, expanded: false });
              onProgress(patchCount);
            }
          } else if (event.type === "done") {
            onDone(event.queueId);
          } else if (event.type === "error") {
            throw new Error(event.error);
          }
        }
      }
    })
    .catch((error) => {
      if (signal?.aborted) {
        return;
      }

      onError(error instanceof Error ? error.message : "Unable to generate patch queue");
    });
}

export default function PatchReviewPage() {
  const [patches, setPatches] = useState<PatchCard[]>([]);
  const [loadingState, setLoadingState] = useState<LoadingState>("idle");
  const [generationProgress, setGenerationProgress] = useState(0);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projectPath, setProjectPath] = useState("");
  const [logLines, setLogLines] = useState<Array<{ time: string; text: string; type: string }>>([]);
  void logLines;

  useEffect(() => {
    async function hydratePatches() {
      setLoadingState("loading-queue");
      setError(null);

      const queueId = loadStoredPatchQueueId();
      const scanReport = loadStoredScanReport();

      if (scanReport) {
        setProjectPath(scanReport.targetPath);
      }

      const storedPatchTaskId = window.sessionStorage.getItem("active-patch-task-id");

      if (storedPatchTaskId) {
        try {
          const taskResponse = await fetch(`/api/task/${encodeURIComponent(storedPatchTaskId)}`);

          if (taskResponse.ok) {
            const taskPayload = await taskResponse.json();
            const task = taskPayload.task as { status: string; taskId: string };

            if (task.status === "running" || task.status === "pending") {
              setLogLines?.((current) => [
                ...current,
                { time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `Reconnecting to active patch task ${task.taskId}...`, type: "ai" as const },
              ]);

              const liveResponse = await fetch(`/api/task/${encodeURIComponent(storedPatchTaskId)}/live`);

              if (liveResponse.ok) {
                const liveTaskId = liveResponse.headers.get("X-Task-Id") ?? storedPatchTaskId;
                window.sessionStorage.setItem("active-patch-task-id", liveTaskId);

                const reconnectPath = scanReport ? scanReport.targetPath : undefined;
                const scanResultForReconnect = scanReport ?? await loadPersistedScanResult(reconnectPath);

                await processPatchLiveStream(
                  liveResponse,
                  scanResultForReconnect
                );
                return;
              }
            }

            if (task.status === "completed" || task.status === "failed" || task.status === "cancelled") {
              window.sessionStorage.removeItem("active-patch-task-id");
            }
          }
        } catch {
          window.sessionStorage.removeItem("active-patch-task-id");
        }
      }

      if (queueId) {
        try {
          const response = await fetch(
            `/api/patch/queue?projectPath=${encodeURIComponent(scanReport?.targetPath ?? "")}`
          );

          if (!response.ok) {
            throw new Error(`Failed to load queue (${response.status})`);
          }

          const payload = (await response.json()) as { queue: PatchQueue; error?: string };

          if (payload.error) {
            throw new Error(payload.error);
          }

          const cards = mapQueueToCards(payload.queue);
          setPatches(cards);
          setGenerationProgress(cards.length);
          setLoadingState("ready");
          return;
        } catch {
          setLoadingState("error");

          if (!scanReport) {
            setError("No scan result or patch queue found. Run a scan first to generate patch candidates.");
            return;
          }

          setLoadingState("generating");
        }
      }

      if (!scanReport) {
        setPatches([]);
        setError("No scan result found. Run a scan first to generate patch candidates.");
        setLoadingState("error");
        return;
      }

      setLoadingState("generating");
      setGenerationProgress(0);

      streamGeneratePatches(
        scanReport,
        (patch) => {
          setPatches((current) => [...current, patch]);
        },
        (count) => {
          setGenerationProgress(count);
        },
        (queueId) => {
          window.sessionStorage.setItem(
            "latest-patch-queue",
            JSON.stringify({ queue: { queueId, patches: [], validationErrors: [] } })
          );
          setLoadingState("ready");
        },
        (streamError) => {
          setError(streamError);
          setLoadingState("error");
        }
      );
    }

    async function processPatchLiveStream(
      response: Response,
      scanResultData: WorkspaceScanResult | null
    ) {
      const reader = response.body?.getReader();

      if (!reader) {
        setError("Patch stream is unavailable");
        setLoadingState("error");
        return;
      }

      setLoadingState("generating");
      setGenerationProgress(0);

      const decoder = new TextDecoder();
      let buffered = "";
      let patchCount = 0;

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        buffered += decoder.decode(value, { stream: true });
        const lines = buffered.split(/\r?\n/);
        buffered = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) {
            continue;
          }

          let event: Record<string, unknown>;

          try {
            event = JSON.parse(line);
          } catch {
            continue;
          }

          if (event.type === "patch" && event.patch) {
            const patchData = event.patch as { id: string; title: string; severity: string; status: string; confidence: number; riskReductionEstimate: number; explanation: string; operations: unknown[]; jsonPatches: unknown[]; lineHint?: number };
            const cards = mapQueueToCards({
              queueId: "",
              targetPath: scanResultData?.targetPath ?? "",
              patches: [patchData as QueuePatch],
            });

            if (cards.length > 0) {
              patchCount++;
              setPatches((current) => [...current, { ...cards[0], checked: true, expanded: false }]);
              setGenerationProgress(patchCount);
            }
          } else if (event.type === "done") {
            const doneQueueId = (event.queueId ?? "") as string;
            window.sessionStorage.setItem(
              "latest-patch-queue",
              JSON.stringify({ queue: { queueId: doneQueueId, patches: [], validationErrors: [] } })
            );
            window.sessionStorage.removeItem("active-patch-task-id");
            setLoadingState("ready");
          } else if (event.type === "error" && typeof event.error === "string") {
            setError(event.error);
            setLoadingState("error");
          }
        }
      }
    }

    async function loadPersistedScanResult(projectPath?: string): Promise<WorkspaceScanResult | null> {
      try {
        const params = new URLSearchParams();

        if (projectPath) {
          params.set("projectPath", projectPath);
        }

        const response = await fetch(`/api/scan?${params.toString()}`);

        if (!response.ok) {
          return null;
        }

        return (await response.json()) as WorkspaceScanResult;
      } catch {
        return null;
      }
    }

    void hydratePatches();
  }, []);

  const selectedCount = useMemo(
    () => patches.filter((patch) => patch.checked && patch.status !== "Applied").length,
    [patches]
  );

  const allChecked = useMemo(() => {
    const selectablePatches = patches.filter((patch) => patch.status !== "Applied");

    if (selectablePatches.length === 0) {
      return false;
    }

    return selectablePatches.every((patch) => patch.checked);
  }, [patches]);

  const readyPatchCount = useMemo(
    () => patches.filter((patch) => patch.status === "Generated" || patch.status === "Approved").length,
    [patches]
  );

  const statusCounts = useMemo(() => {
    const generated = patches.filter((p) => p.status === "Generated").length;
    const approved = patches.filter((p) => p.status === "Approved").length;
    const applied = patches.filter((p) => p.status === "Applied").length;
    const rejected = patches.filter((p) => p.status === "Rejected").length;

    return { generated, approved, applied, rejected };
  }, [patches]);

  const toggleDiff = async (patchId: string) => {
    const patch = patches.find((p) => p.id === patchId);

    if (!patch) {
      return;
    }

    const shouldExpand = !patch.expanded;

    setPatches((current) =>
      current.map((p) =>
        p.id === patchId ? { ...p, expanded: !p.expanded } : p
      )
    );

    if (shouldExpand && !patch.originalContent) {
      try {
        const originalContent = await loadFileContent(patch.filePath);

        const modifiedContent = applyOperationsToContent(
          originalContent,
          patch.jsonPatches.flatMap((fp) =>
            fp.patches
              .filter((op) => op.op !== "test")
              .map((op) => {
                if (op.path === "/content" && typeof op.value === "object" && op.value !== null) {
                  const val = op.value as { old: string; new: string };

                  return {
                    file: fp.file,
                    operation: "replace",
                    oldString: val.old,
                    newString: val.new,
                  };
                }

                return {
                  file: fp.file,
                  operation: op.op,
                  replacement: typeof op.value === "string" ? op.value : JSON.stringify(op.value),
                };
              })
          ) as Array<{
            file: string;
            operation: string;
            replacement?: string;
            oldString?: string;
            newString?: string;
          }>
        );

        setPatches((current) =>
          current.map((p) =>
            p.id === patchId
              ? { ...p, originalContent, modifiedContent, fileLoadingError: undefined }
              : p
          )
        );
      } catch (loadError) {
        setPatches((current) =>
          current.map((p) =>
            p.id === patchId
              ? {
                  ...p,
                  fileLoadingError: loadError instanceof Error ? loadError.message : "Failed to load file",
                }
              : p
          )
        );
      }
    }
  };

  const setAllChecked = (checked: boolean) => {
    setPatches((current) =>
      current.map((patch) =>
        patch.status === "Applied" ? patch : { ...patch, checked }
      )
    );
  };

  const toggleChecked = (id: string) => {
    setPatches((current) =>
      current.map((patch) =>
        patch.id === id && patch.status !== "Applied"
          ? { ...patch, checked: !patch.checked }
          : patch
      )
    );
  };

  const skipSelected = () => {
    setPatches((current) =>
      current.map((patch) =>
        patch.checked && patch.status !== "Applied"
          ? { ...patch, checked: false, status: "Rejected" }
          : patch
      )
    );
  };

  const applySelected = async () => {
    const approvedPatchIds = patches
      .filter((patch) => patch.checked && patch.status !== "Applied")
      .map((patch) => patch.id);

    if (approvedPatchIds.length === 0) {
      return;
    }

    setIsApplying(true);
    setError(null);

    try {
      const response = await fetch("/api/patch/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approvedPatchIds,
          projectPath,
        }),
      });

      if (!response.ok) {
        throw new Error(`Patch apply failed (${response.status})`);
      }

      const payload = (await response.json()) as {
        appliedPatchIds: string[];
        failedPatchIds: string[];
      };

      const appliedSet = new Set(payload.appliedPatchIds);
      const failedSet = new Set(payload.failedPatchIds);

      setPatches((current) =>
        current.map((patch) => {
          if (appliedSet.has(patch.id)) {
            return { ...patch, checked: false, status: "Applied" };
          }

          if (failedSet.has(patch.id)) {
            return { ...patch, status: "Failed" };
          }

          if (patch.checked && patch.status === "Generated") {
            return { ...patch, status: "Approved" };
          }

          return patch;
        })
      );
    } catch (applyError) {
      setError(applyError instanceof Error ? applyError.message : "Unable to apply selected patches");
    } finally {
      setIsApplying(false);
    }
  };

  const regeneratePatches = () => {
    const scanReport = loadStoredScanReport();

    if (!scanReport) {
      setError("No scan result found. Run a scan first to generate patch candidates.");
      return;
    }

    setLoadingState("generating");
    setGenerationProgress(0);
    setPatches([]);
    setError(null);
    window.sessionStorage.removeItem("latest-patch-queue");

    streamGeneratePatches(
      scanReport,
      (patch) => {
        setPatches((current) => [...current, patch]);
      },
      (count) => {
        setGenerationProgress(count);
      },
      (queueId) => {
        window.sessionStorage.setItem(
          "latest-patch-queue",
          JSON.stringify({ queue: { queueId, patches: [], validationErrors: [] } })
        );
        setLoadingState("ready");
      },
      (streamError) => {
        setError(streamError);
        setLoadingState("error");
      }
    );
  };

  const severityClass = (severity: PatchCard["severity"]) =>
    severity === "high"
      ? "bg-error-container/20 border border-error text-error"
      : "bg-surface-tint/20 border border-surface-tint text-surface-tint";

  const statusClass = (status: PatchCard["status"]) => {
    if (status === "Applied") {
      return "text-secondary-fixed border-secondary-fixed/30 bg-secondary-fixed/10";
    }

    if (status === "Failed") {
      return "text-error border-error/40 bg-error/10";
    }

    if (status === "Rejected") {
      return "text-outline border-outline-variant bg-surface-variant";
    }

    if (status === "Approved") {
      return "text-primary border-primary/40 bg-primary/10";
    }

    return "text-secondary-fixed border-secondary-fixed/30 bg-secondary-fixed/10";
  };

  const renderPatch = (patch: PatchCard) => {
    if (!patch.expanded) {
      return (
        <div className="p-gutter-xs overflow-x-auto diff-scroll font-data-mono text-[12px] leading-relaxed whitespace-pre text-on-surface-variant/50">
          <div className="px-2 italic">Diff viewer expanding...</div>
        </div>
      );
    }

    if (patch.fileLoadingError) {
      return (
        <div className="p-gutter-xs overflow-x-auto diff-scroll font-data-mono text-[12px] leading-relaxed">
          <div className="p-4 bg-error-container/10 border border-error text-error rounded">
            <div className="font-bold mb-2">Error loading file</div>
            <div>{patch.fileLoadingError}</div>
          </div>
        </div>
      );
    }

    if (!patch.originalContent || !patch.modifiedContent) {
      return (
        <div className="p-gutter-xs overflow-x-auto diff-scroll font-data-mono text-[12px] leading-relaxed text-on-surface-variant/50">
          <div className="px-2 italic">Loading file content...</div>
        </div>
      );
    }

    const language = detectLanguage(patch.filePath);

    return (
      <div className="w-full h-72 bg-surface rounded border border-outline-variant overflow-hidden">
        <MonacoDiffViewer
          originalContent={patch.originalContent}
          modifiedContent={patch.modifiedContent}
          filePath={patch.filePath}
          language={language}
          line={patch.line}
        />
      </div>
    );
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-surface overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar activePage="patch-review" />
        <main className="flex-1 flex flex-col min-w-0 h-full relative z-10">
          <div className="flex-1 overflow-y-auto bg-background p-6 flex flex-col gap-6 pb-24 relative scanline-effect">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end border-b border-outline-variant pb-4 gap-4">
              <div className="flex flex-col">
                <h1 className="font-mono text-display-lg font-bold tracking-tight text-on-surface uppercase">
                  PATCH REVIEW
                </h1>
                <p className="font-mono text-xs text-on-surface-variant mt-1 flex items-center gap-2">
                  <span className="material-symbols-outlined text-base">healing</span>
                  Review and apply suggested fixes for vulnerabilities identified in Scan ID #AX-774-9.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 shrink-0">
                <button
                  onClick={regeneratePatches}
                  disabled={loadingState === "generating" || loadingState === "loading-queue"}
                  className="border border-outline-variant text-on-surface px-4 py-2 hover:bg-surface-variant font-mono text-xs font-bold tracking-widest transition-colors duration-150 rounded flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span className={`material-symbols-outlined text-lg ${loadingState === "generating" ? "animate-spin" : ""}`}>
                    {loadingState === "generating" ? "progress_activity" : "refresh"}
                  </span>
                  {loadingState === "generating" ? "GENERATING..." : "REGENERATE"}
                </button>
                <button className="border border-outline-variant text-on-surface px-4 py-2 hover:bg-surface-variant font-mono text-xs font-bold tracking-widest transition-colors duration-150 rounded flex items-center gap-2">
                  <span className="material-symbols-outlined text-lg">download</span>
                  EXPORT PATCHES
                </button>
              </div>
            </div>

            {loadingState === "ready" && patches.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-outline-variant border border-outline-variant w-full">
                <div className="bg-surface-container p-3 flex flex-col justify-between">
                  <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">Total Patches</div>
                  <div className="font-mono text-display-md font-bold text-on-surface mt-2">{patches.length}</div>
                  <div className="text-xs text-on-surface-variant mt-2">Generated</div>
                </div>
                <div className="bg-surface-container p-3 flex flex-col justify-between">
                  <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">Pending Review</div>
                  <div className="font-mono text-display-md font-bold text-error mt-2">{statusCounts.generated + statusCounts.approved}</div>
                  <div className="text-xs text-on-surface-variant mt-2">Requires human review</div>
                </div>
                <div className="bg-surface-container p-3 flex flex-col justify-between">
                  <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">Applied</div>
                  <div className="font-mono text-display-md font-bold text-secondary mt-2">{statusCounts.applied}</div>
                  <div className="text-xs text-on-surface-variant mt-2">Deployed</div>
                </div>
                <div className="bg-surface-container p-3 flex flex-col justify-between">
                  <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">Rejected</div>
                  <div className="font-mono text-display-md font-bold text-outline mt-2">{statusCounts.rejected}</div>
                  <div className="text-xs text-on-surface-variant mt-2">Skipped</div>
                </div>
              </div>
            )}

            {loadingState === "generating" && (
              <GeneratingOverlay
                count={generationProgress}
                total={loadStoredScanReport()?.semgrep?.issues?.length}
              />
            )}

            {patches.length > 0 && (
              <div className="bg-surface-container border border-outline-variant p-panel-padding mb-gutter-md flex flex-wrap items-center justify-between gap-4 top-0 z-20 shadow-[0_4px_20px_rgba(0,0,0,0.5)]">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <input
                      checked={allChecked}
                      className="industrial-checkbox"
                      id="selectAll"
                      onChange={(event) => setAllChecked(event.target.checked)}
                      type="checkbox"
                    />
                    <label
                      className="font-data-mono text-data-mono text-on-surface cursor-pointer select-none"
                      htmlFor="selectAll"
                    >
                      SELECT ALL
                    </label>
                  </div>
                  <div className="h-4 w-[1px] bg-outline-variant"></div>
                  <div className="font-data-mono text-data-mono text-primary flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px]">list_alt</span>
                    {readyPatchCount} PATCHES READY
                  </div>
                </div>
                <button
                  onClick={applySelected}
                  disabled={isApplying || selectedCount === 0}
                  className="bg-primary text-on-primary px-4 py-2 font-mono text-xs font-bold tracking-widest hover:bg-primary-fixed-dim transition-colors duration-150 rounded flex items-center gap-2 shadow-[inset_0_0_8px_rgba(0,0,0,0.3)] disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[16px] font-bold">check_circle</span>
                  {isApplying ? "APPLYING..." : "APPLY ALL"}
                </button>
              </div>
            )}

            <div className="flex flex-col gap-unit">
              {(loadingState === "loading-queue" || loadingState === "idle") && (
                <LoadingSkeleton count={5} />
              )}

              {error && (
                <div className="bg-error/10 border border-error/40 p-panel-padding font-data-mono text-data-mono text-error">
                  {error}
                </div>
              )}

              {loadingState === "ready" && patches.length === 0 && !error && (
                <div className="bg-surface-container border border-outline-variant p-panel-padding font-data-mono text-data-mono text-on-surface-variant">
                  No generated patches found for the current scan.
                </div>
              )}

              {loadingState === "generating" && patches.length === 0 && !error && (
                <LoadingSkeleton count={3} />
              )}

              {patches.map((patch) => (
                <div
                  key={patch.id}
                  className={`bg-surface-container border border-outline-variant transition-colors hover:border-outline`}
                >
                  <div
                    className="p-panel-padding flex items-start gap-4 cursor-pointer"
                    onClick={() => toggleDiff(patch.id)}
                  >
                    <div className="pt-1">
                      <input
                        checked={patch.checked}
                        className="industrial-checkbox patch-checkbox"
                        onChange={() => toggleChecked(patch.id)}
                        onClick={(event) => event.stopPropagation()}
                        type="checkbox"
                      />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`font-label-sm text-[10px] px-1.5 py-0.5 uppercase tracking-widest ${severityClass(
                            patch.severity
                          )}`}
                        >
                          [{patch.severity.toUpperCase()}]
                        </span>
                        <h3 className="font-data-mono text-data-mono text-on-surface font-bold">
                          {patch.title}
                        </h3>
                        <span className={`font-data-mono text-[10px] px-2 py-0.5 border uppercase ${statusClass(patch.status)}`}>
                          {patch.status}
                        </span>
                      </div>
                      <div className="font-data-mono text-[11px] text-on-surface-variant flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px]">folder</span>
                        {patch.filePath}:{patch.line}
                      </div>
                      <div className="font-data-mono text-[10px] text-on-surface-variant mt-2 flex flex-wrap gap-4">
                        <span>CONFIDENCE {(patch.confidence * 100).toFixed(0)}%</span>
                        <span>RISK REDUCTION {(patch.riskReductionEstimate * 100).toFixed(0)}%</span>
                      </div>
                      <p className="font-data-mono text-[11px] text-on-surface-variant mt-2">
                        {patch.explanation}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      {patch.autoPatchable && (
                        <span className="text-secondary-fixed font-data-mono text-[11px] border border-secondary-fixed/30 bg-secondary-fixed/10 px-2 py-0.5 rounded-sm flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">auto_fix_high</span>
                          Auto-patchable
                        </span>
                      )}
                      <button className="text-on-surface-variant hover:text-primary transition-colors flex items-center gap-1 font-label-sm">
                        <span
                          className={`material-symbols-outlined text-[18px] transition-transform duration-200 ${
                            patch.expanded ? "rotate-180" : ""
                          }`}
                          id={`icon-${patch.id}`}
                        >
                          keyboard_arrow_down
                        </span>
                      </button>
                    </div>
                  </div>

                  <div
                    className={`border-t border-outline-variant bg-surface-container-lowest overflow-hidden transition-all duration-300 ${
                      patch.expanded ? "" : "hidden"
                    }`}
                    id={patch.id}
                  >
                    {renderPatch(patch)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <footer className="fixed bottom-0 right-0 left-0 md:left-[220px] bg-surface-dim/95 backdrop-blur border-t border-outline-variant p-panel-padding flex justify-between items-center z-50 shadow-[0_-4px_20px_rgba(0,0,0,0.4)]">
            <div className="font-data-mono text-data-mono text-primary flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">rule</span>
              <span>{selectedCount}</span> PATCHES SELECTED
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={skipSelected}
                className="border border-outline-variant text-on-surface px-4 py-2 hover:bg-surface-variant font-mono text-xs font-bold tracking-widest transition-colors duration-150 rounded flex items-center gap-2"
              >
                SKIP SELECTED
              </button>
              <button
                onClick={applySelected}
                disabled={isApplying || selectedCount === 0}
                className="bg-primary text-on-primary px-4 py-2 font-mono text-xs font-bold tracking-widest hover:bg-primary-fixed-dim transition-colors duration-150 rounded flex items-center gap-2 shadow-[inset_0_0_8px_rgba(0,0,0,0.3)] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                APPLY SELECTED
              </button>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
