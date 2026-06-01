"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";
import { Header } from "@/components/Header";
import { PipelineExecution, type PipelineStage } from "@/components/pipeline/PipelineExecution";
import { ExecutionLog, type LogLine } from "@/components/pipeline/ExecutionLog";
import { IssueCounter } from "@/components/pipeline/IssueCounter";
import { type WorkspaceScanResult } from "@/lib/scan";

type TaskStatus = "pending" | "running" | "completed" | "failed" | "cancelled";
type PipelinePhase = "loading" | "code-scan" | "dependency-check" | "ai-analysis" | "patch-engine" | "verification" | "completed" | "failed";

interface TaskRecord {
  taskId: string;
  taskType: "scan" | "patch-generate" | "patch-apply";
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  error: string | null;
  projectPath: string | null;
  scanResultPath: string | null;
  patchQueueId: string | null;
  events: Array<{ type: string; timestamp: string; data?: unknown }>;
  metadata: Record<string, unknown>;
}

interface PhaseTransition {
  phase: PipelinePhase;
  timestamp: string;
  progress: number;
  detail?: string;
}

const PHASE_TO_STAGE_ID: Record<PipelinePhase, number> = {
  "loading": 1,
  "code-scan": 2,
  "dependency-check": 3,
  "ai-analysis": 4,
  "patch-engine": 5,
  "verification": 6,
  "completed": 6,
  "failed": 1,
};

function createInitialPipelineStages(): PipelineStage[] {
  return [
    { id: 1, name: "Load Source Code", status: "completed", progress: 100, time: "DONE", icon: "check" },
    { id: 2, name: "Code Pattern Scan", status: "pending", progress: 0, time: "PENDING", icon: "search" },
    { id: 3, name: "Dependency Check", status: "pending", progress: 0, time: "PENDING", icon: "fact_check" },
    { id: 4, name: "AI Analysis", status: "pending", progress: 0, time: "PENDING", icon: "memory" },
    { id: 5, name: "Automated Patch Engine", status: "pending", progress: 0, time: "PENDING", icon: "build" },
    { id: 6, name: "Integrity Verification", status: "pending", progress: 0, time: "PENDING", icon: "fact_check" },
  ];
}

function applyPhaseTransition(stages: PipelineStage[], transition: PhaseTransition): PipelineStage[] {
  const activeId = PHASE_TO_STAGE_ID[transition.phase] ?? 1;

  return stages.map((stage) => {
    if (stage.id < activeId) {
      return { ...stage, status: "completed" as const, progress: 100, time: "DONE" };
    }

    if (stage.id === activeId) {
      if (transition.phase === "completed") {
        return { ...stage, status: "completed" as const, progress: 100, time: "DONE" };
      }

      if (transition.phase === "failed") {
        return { ...stage, status: "completed" as const, progress: 100, time: "FAILED" };
      }

      return { ...stage, status: "active" as const, progress: transition.progress, time: "RUNNING..." };
    }

    if (transition.phase === "completed") {
      return { ...stage, status: "completed" as const, progress: 100, time: "DONE" };
    }

    return { ...stage, status: "pending" as const, progress: 0, time: "PENDING" };
  });
}

async function fetchTaskStatus(taskId: string): Promise<TaskRecord | null> {
  try {
    const response = await fetch(`/api/task/${encodeURIComponent(taskId)}`);
    if (!response.ok) return null;
    const payload = await response.json();
    return (payload.task as TaskRecord) ?? null;
  } catch { return null; }
}

async function loadPersistedScanResult(projectPath?: string): Promise<WorkspaceScanResult | null> {
  try {
    const params = new URLSearchParams();
    if (projectPath) params.set("projectPath", projectPath);
    const response = await fetch(`/api/scan?${params.toString()}`);
    if (!response.ok) return null;
    return (await response.json()) as WorkspaceScanResult;
  } catch { return null; }
}

async function loadPersistedPatchQueue(projectPath?: string): Promise<{ queueId: string; patchCount: number } | null> {
  try {
    const params = new URLSearchParams();
    if (projectPath) params.set("projectPath", projectPath);
    const response = await fetch(`/api/patch/queue?${params.toString()}`);
    if (!response.ok) return null;
    const payload = await response.json();
    if (payload.error) return null;
    return { queueId: payload.queue?.queueId, patchCount: payload.queue?.patches?.length ?? 0 };
  } catch { return null; }
}

export default function ScanPipelinePage() {
  const [isScanning, setIsScanning] = useState(true);
  const [logLines, setLogLines] = useState<LogLine[]>([]);
  const [pipelineStages, setPipelineStages] = useState<PipelineStage[]>(createInitialPipelineStages());
  const [scanResult, setScanResult] = useState<WorkspaceScanResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);

  const targetPath = useMemo(() => {
    if (typeof window === "undefined") return undefined;
    try {
      const storedRequest = window.sessionStorage.getItem("latest-scan-request");
      if (!storedRequest) return undefined;
      const parsedRequest = JSON.parse(storedRequest) as { path?: string };
      return parsedRequest.path;
    } catch { return undefined; }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;

    async function recoverAndRun() {
      setIsScanning(true);
      setScanError(null);

      const storedScanTaskId = window.sessionStorage.getItem("active-scan-task-id");
      const storedPatchTaskId = window.sessionStorage.getItem("active-patch-task-id");

      if (storedScanTaskId) {
        const task = await fetchTaskStatus(storedScanTaskId);

        if (task && (task.status === "running" || task.status === "pending" || task.status === "completed")) {
          setActiveTaskId(task.taskId);
          setLogLines([{ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `Resuming task ${task.taskId}...`, type: "section" }]);
          await reconnectToTask(storedScanTaskId, controller.signal);

          const currentPatchTaskId = window.sessionStorage.getItem("active-patch-task-id");

          if (currentPatchTaskId && currentPatchTaskId !== storedPatchTaskId) {
            const patchTask = await fetchTaskStatus(currentPatchTaskId);

            if (patchTask && (patchTask.status === "running" || patchTask.status === "pending")) {
              const persistedScan = scanResult ?? await loadPersistedScanResult(targetPath);

              if (persistedScan) {
                setActiveTaskId(patchTask.taskId);
                await reconnectPatchTask(currentPatchTaskId, persistedScan, controller.signal);
              }
            }
          } else if (storedPatchTaskId) {
            const patchTask = await fetchTaskStatus(storedPatchTaskId);

            if (patchTask && (patchTask.status === "running" || patchTask.status === "pending")) {
              const persistedScan = scanResult ?? await loadPersistedScanResult(targetPath);

              if (persistedScan) {
                setActiveTaskId(patchTask.taskId);
                await reconnectPatchTask(storedPatchTaskId, persistedScan, controller.signal);
              }
            }
          }

          return;
        }

        if (task && (task.status === "failed" || task.status === "cancelled")) {
          window.sessionStorage.removeItem("active-scan-task-id");
        }
      }

      if (storedPatchTaskId) {
        const patchTask = await fetchTaskStatus(storedPatchTaskId);

        if (patchTask && (patchTask.status === "running" || patchTask.status === "pending")) {
          const persistedScan = await loadPersistedScanResult(targetPath);

          if (persistedScan) {
            setActiveTaskId(patchTask.taskId);
            setScanResult(persistedScan);
            window.sessionStorage.setItem("latest-scan-result", JSON.stringify(persistedScan));
            setLogLines([{ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `Resuming patch task ${patchTask.taskId}...`, type: "section" }]);
            await reconnectPatchTask(storedPatchTaskId, persistedScan, controller.signal);
            return;
          }
        }

        if (patchTask && (patchTask.status === "failed" || patchTask.status === "cancelled")) {
          window.sessionStorage.removeItem("active-patch-task-id");
        }
      }

      await startNewScan(controller.signal);
    }

    async function reconnectToTask(taskId: string, signal: AbortSignal) {
      try {
        const response = await fetch(`/api/task/${encodeURIComponent(taskId)}/live`, { signal });
        if (!response.ok) throw new Error(`Unable to reconnect to task (${response.status})`);
        await processScanStream(response, signal);
      } catch (error) {
        if (signal.aborted) return;
        const message = error instanceof Error ? error.message : "Unable to reconnect to task";
        setScanError(message);
        setLogLines((current) => [...current, { time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `RECONNECTION FAILED: ${message}`, type: "critical" as const }]);
        setIsScanning(false);
      }
    }

    async function reconnectPatchTask(patchTaskId: string, scanResultData: WorkspaceScanResult, signal: AbortSignal) {
      try {
        const response = await fetch(`/api/task/${encodeURIComponent(patchTaskId)}/live`, { signal });
        if (!response.ok) throw new Error(`Unable to reconnect to patch task (${response.status})`);
        await processPatchStream(response, scanResultData, signal);
      } catch (error) {
        if (signal.aborted) return;
        const message = error instanceof Error ? error.message : "Unable to reconnect to patch task";
        setScanError(message);
        setIsScanning(false);
      }
    }

    async function startNewScan(signal: AbortSignal) {
      setScanResult(null);
      setPipelineStages(createInitialPipelineStages());
      setLogLines([
        { time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: "PIPELINE READY. STARTING SCAN JOB...", type: "section" },
        { time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `Target: ${targetPath ?? "workspace root"}`, type: "normal" },
      ]);

      try {
        const response = await fetch("/api/scan/live", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: targetPath, codeChecks: true, dependencyChecks: true }),
          signal,
        });

        const taskId = response.headers.get("X-Task-Id");
        if (taskId) {
          window.sessionStorage.setItem("active-scan-task-id", taskId);
          setActiveTaskId(taskId);
        }

        if (!response.ok) throw new Error(`Unable to complete scan (${response.status})`);
        await processScanStream(response, signal);
      } catch (error) {
        if (signal.aborted) return;
        const message = error instanceof Error ? error.message : "Unable to complete scan";
        setScanError(message);
        setLogLines((current) => [...current, { time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `SCAN FAILED: ${message}`, type: "critical" }]);
      } finally {
        if (!signal.aborted) setIsScanning(false);
      }
    }

    async function processScanStream(response: Response, signal: AbortSignal) {
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Scan stream is unavailable");

      const decoder = new TextDecoder();
      let buffered = "";

      const appendLog = (line: LogLine) => setLogLines((current) => [...current, line]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffered += decoder.decode(value, { stream: true });
        const lines = buffered.split(/\r?\n/);
        buffered = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          let event: Record<string, unknown>;
          try { event = JSON.parse(line); } catch { continue; }

          if (event.type === "phase" && typeof event.phase === "string") {
            const transition: PhaseTransition = {
              phase: event.phase as PipelinePhase,
              timestamp: new Date().toISOString(),
              progress: typeof event.progress === "number" ? event.progress : 0,
              detail: typeof event.detail === "string" ? event.detail : undefined,
            };
            setPipelineStages((current) => applyPhaseTransition(current, transition));
            continue;
          }

          if (event.type === "log" && typeof event.line === "object" && event.line !== null) {
            const logLine = event.line as { time?: string; text?: string; type?: string };
            appendLog({
              time: logLine.time ?? new Date().toLocaleTimeString("en-US", { hour12: false }),
              text: logLine.text ?? "",
              type: (["normal", "section", "warning", "critical", "error", "info", "active", "ai"].includes(logLine.type ?? "") ? logLine.type : "normal") as LogLine["type"],
            });
            continue;
          }

          if (event.type === "scan_log" && typeof event.message === "string") {
            appendLog({ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: event.message, type: "ai" });
            continue;
          }

          if (event.type === "result" && event.result) {
            const result = event.result as WorkspaceScanResult;
            setScanResult(result);
            window.sessionStorage.setItem("latest-scan-result", JSON.stringify(result));
            appendLog({ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: "Running finding normalization, grouping, context extraction, and patch request building...", type: "ai" });

            setPipelineStages((current) => applyPhaseTransition(current, { phase: "ai-analysis", timestamp: new Date().toISOString(), progress: 70, detail: "Preparing findings for patch generation" }));

            const scanTaskId = window.sessionStorage.getItem("active-scan-task-id") ?? undefined;

            try {
              const patchResponse = await fetch("/api/patch/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ scanResult: result, projectPath: result.targetPath, taskId: scanTaskId }),
                signal,
              });

              const patchTaskId = patchResponse.headers.get("X-Task-Id");
              if (patchTaskId) {
                window.sessionStorage.setItem("active-patch-task-id", patchTaskId);
                setActiveTaskId(patchTaskId);
              }

              if (!patchResponse.ok) throw new Error(`Patch generation failed (${patchResponse.status})`);
              await processPatchStream(patchResponse, result, signal);
            } catch (patchError) {
              if (signal.aborted) return;
              throw patchError;
            }
            continue;
          }

          if (event.type === "task_id" && typeof event.taskId === "string") {
            window.sessionStorage.setItem("active-scan-task-id", event.taskId);
            setActiveTaskId(event.taskId);
            continue;
          }

          if (event.type === "task_completed" && event.data) {
            const data = event.data as { status?: string };
            if (data.status === "completed") {
              const persistedScan = await loadPersistedScanResult(targetPath);
              if (persistedScan) {
                setScanResult(persistedScan);
                window.sessionStorage.setItem("latest-scan-result", JSON.stringify(persistedScan));
                setPipelineStages((current) => applyPhaseTransition(current, { phase: "completed", timestamp: new Date().toISOString(), progress: 100 }));
                const persistedQueue = await loadPersistedPatchQueue(targetPath);
                if (persistedQueue) {
                  window.sessionStorage.setItem("latest-patch-queue", JSON.stringify({ queue: { queueId: persistedQueue.queueId, patches: [], validationErrors: [] } }));
                }
                setIsScanning(false);
              }
            }
            continue;
          }

          if (event.type === "error" && typeof event.error === "string") {
            throw new Error(event.error);
          }
        }
      }
    }

    async function processPatchStream(response: Response, scanResultData: WorkspaceScanResult, _signal: AbortSignal) {
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Patch stream is unavailable");

      const decoder = new TextDecoder();
      let patchBuffered = "";
      let patchCount = 0;
      const appendLog = (line: LogLine) => setLogLines((current) => [...current, line]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        patchBuffered += decoder.decode(value, { stream: true });
        const patchLines = patchBuffered.split(/\r?\n/);
        patchBuffered = patchLines.pop() ?? "";

        for (const patchLine of patchLines) {
          if (!patchLine.trim()) continue;
          let patchEvent: Record<string, unknown>;
          try { patchEvent = JSON.parse(patchLine); } catch { continue; }

          if (patchEvent.type === "phase" && typeof patchEvent.phase === "string") {
            const transition: PhaseTransition = {
              phase: patchEvent.phase as PipelinePhase,
              timestamp: new Date().toISOString(),
              progress: typeof patchEvent.progress === "number" ? patchEvent.progress : 0,
              detail: typeof patchEvent.detail === "string" ? patchEvent.detail : undefined,
            };
            setPipelineStages((current) => applyPhaseTransition(current, transition));
            continue;
          }

          if (patchEvent.type === "log" && typeof patchEvent.message === "string") {
            appendLog({ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: patchEvent.message as string, type: "ai" });
            continue;
          }

          if (patchEvent.type === "scan_log" && typeof patchEvent.message === "string") {
            appendLog({ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: patchEvent.message as string, type: "ai" });
            continue;
          }

          if (patchEvent.type === "patch" && patchEvent.patch) {
            const patch = patchEvent.patch as { id: string; title: string };
            patchCount++;
            appendLog({ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `Generated ${patch.id}: ${patch.title}`, type: "ai" });
            setPipelineStages((current) => applyPhaseTransition(current, { phase: "patch-engine", timestamp: new Date().toISOString(), progress: Math.min(95, patchCount * 15), detail: `Generated ${patchCount} patches` }));
            continue;
          }

          if (patchEvent.type === "done") {
            const queueId = (patchEvent.queueId ?? "") as string;
            const patchEventCount = (patchEvent.patchCount ?? 0) as number;
            const validationErrors = (patchEvent.validationErrors ?? []) as string[];

            window.sessionStorage.setItem("latest-patch-queue", JSON.stringify({ queue: { queueId, patches: [], validationErrors } }));

            appendLog({ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `Patch engine generated ${patchEventCount} structured patches.`, type: "ai" });

            if (validationErrors.length > 0) {
              appendLog({ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `Patch validation rejected ${validationErrors.length} invalid operations.`, type: "warning" });
            }

            setPipelineStages((current) => applyPhaseTransition(current, { phase: "completed", timestamp: new Date().toISOString(), progress: 100 }));
            appendLog({ time: new Date().toLocaleTimeString("en-US", { hour12: false }), text: `Scan finished with ${scanResultData.summary.totalIssues} findings. Review queue ${queueId} is ready.`, type: "normal" });
            continue;
          }

          if (patchEvent.type === "error" && typeof patchEvent.error === "string") {
            throw new Error(patchEvent.error as string);
          }
        }
      }
    }

    void recoverAndRun();
    return () => { controller.abort(); };
  }, [targetPath]);

  const handleViewResults = () => {
    if (scanResult) window.sessionStorage.setItem("latest-scan-result", JSON.stringify(scanResult));
    router.push("/scan-results");
  };

  const currentStageName = pipelineStages.find((s) => s.status === "active")?.name
    ?? pipelineStages.find((s) => s.status === "pending")?.name
    ?? "idle";

  const displayTaskId = activeTaskId
    ? `#${activeTaskId.split("-").pop()?.toUpperCase() ?? activeTaskId}`
    : "#SC-INIT";

  const totalIssues = scanResult?.summary?.totalIssues ?? 0;
  const bySeverity = scanResult?.summary?.bySeverity ?? { critical: 0, high: 0, medium: 0, low: 0, info: 0 };

  return (
    <div className="flex flex-col h-screen w-screen bg-surface overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar activePage="scan" />
        <main className="flex-1 flex flex-col min-w-0 relative z-10">
          <div className="px-6 py-4 border-b border-outline-variant bg-surface-dim shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h2 className="font-mono text-2xl font-bold tracking-wider text-on-surface uppercase">
                  SCAN IN PROGRESS
                </h2>
                <span className="bg-primary/10 border border-primary text-primary px-3 py-1 font-mono text-xs rounded text-center tracking-wider font-bold">
                  {displayTaskId}
                </span>
              </div>
              {isScanning && (
                <div className="flex items-center gap-1">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
                  </span>
                  <span className="text-xs font-bold tracking-widest font-mono text-primary uppercase">
                    Active Threading
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 flex flex-col lg:flex-row gap-6 pb-32">
            <PipelineExecution stages={pipelineStages} />
            <ExecutionLog logLines={logLines} stageName={currentStageName} />
          </div>

          {scanError && (
            <div className="px-6 pb-3 text-xs font-mono text-error">
              {scanError}
            </div>
          )}

          <IssueCounter
            isScanning={isScanning}
            onPause={() => setIsScanning(!isScanning)}
            onComplete={handleViewResults}
            totalIssues={totalIssues}
            bySeverity={bySeverity}
          />
        </main>
      </div>
    </div>
  );
}