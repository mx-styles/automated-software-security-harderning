"use client";

import type { PhaseTransition } from "@/lib/task-manager";

export interface ActiveTaskData {
  taskId: string;
  taskType: string;
  createdAt: string;
  targetPath: string | null;
  phases: PhaseTransition[];
}

interface ScanProgressPanelProps {
  activeTask: ActiveTaskData | null;
  loading?: boolean;
}

const STAGE_DEFINITIONS = [
  { label: "Source", phase: "loading" },
  { label: "Pattern", phase: "code-scan" },
  { label: "Dependencies", phase: "dependency-check" },
  { label: "AI Analysis", phase: "ai-analysis" },
  { label: "Patching", phase: "patch-engine" },
  { label: "Verification", phase: "verification" },
] as const;

function formatElapsed(createdAt: string): string {
  const start = new Date(createdAt).getTime();
  const now = Date.now();
  const diffMs = now - start;
  const totalSeconds = Math.floor(diffMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
}

export function ScanProgressPanel({ activeTask, loading }: ScanProgressPanelProps) {
  if (loading) {
    return (
      <section className="bg-surface-container border border-outline-variant flex flex-col relative overflow-hidden">
        <div className="px-3 py-2 border-b border-outline-variant flex justify-between items-center bg-surface-container-highest">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-outline text-base animate-pulse">
              hourglass_empty
            </span>
            <span className="text-xs font-bold tracking-widest font-mono text-outline uppercase">
              LOADING...
            </span>
          </div>
        </div>
        <div className="p-6 flex items-center justify-center">
          <span className="text-xs font-mono text-outline">Loading scan status...</span>
        </div>
      </section>
    );
  }

  if (!activeTask) {
    return (
      <section className="bg-surface-container border border-outline-variant flex flex-col relative overflow-hidden">
        <div className="px-3 py-2 border-b border-outline-variant flex justify-between items-center bg-surface-container-highest">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-outline text-base">
              check_circle
            </span>
            <span className="text-xs font-bold tracking-widest font-mono text-outline uppercase">
              NO ACTIVE SCAN
            </span>
          </div>
        </div>
        <div className="p-6 flex items-center justify-center">
          <span className="text-xs font-mono text-outline">
            No scan is currently running. Start a new scan from the pipeline.
          </span>
        </div>
      </section>
    );
  }

  const completedPhases = new Set(activeTask.phases.map((p) => p.phase));
  const latestPhase = activeTask.phases[activeTask.phases.length - 1];
  const isFailed = latestPhase?.phase === "failed";
  const isCompleted = latestPhase?.phase === "completed";

  const stages = STAGE_DEFINITIONS.map((def) => {
    const completed = completedPhases.has(def.phase) || completedPhases.has("completed");
    const active = latestPhase?.phase === def.phase && !isFailed && !isCompleted;
    return { label: def.label, completed, active };
  });

  const completedCount = stages.filter((s) => s.completed).length;
  const progressPercentage = (completedCount / stages.length) * 100;
  const elapsed = formatElapsed(activeTask.createdAt);

  return (
    <section className={`bg-surface-container border border-outline-variant ${!isFailed && !isCompleted ? "pulse-cyan" : ""} flex flex-col relative overflow-hidden`}>
      <div className="px-3 py-2 border-b border-outline-variant flex justify-between items-center bg-surface-container-highest">
        <div className="flex items-center gap-2">
          <span className={`material-symbols-outlined text-base ${
            isFailed ? "text-error" : isCompleted ? "text-secondary-container" : "text-primary animate-spin"
          }`}>
            {isFailed ? "error" : isCompleted ? "check_circle" : "autorenew"}
          </span>
          <span className={`text-xs font-bold tracking-widest font-mono uppercase ${
            isFailed ? "text-error" : isCompleted ? "text-secondary-container" : "text-primary"
          }`}>
            {isFailed ? "SCAN FAILED" : isCompleted ? "SCAN COMPLETED" : "SCAN IN PROGRESS"}
          </span>
        </div>
        <span className="text-xs font-mono text-outline">Elapsed: {elapsed}</span>
      </div>

      <div className="p-6 flex flex-col gap-6">
        {activeTask.targetPath && (
          <div className="bg-surface-container-lowest p-2 border border-outline-variant rounded-sm">
            <span className="text-xs font-mono text-on-surface">
              Target: {activeTask.targetPath}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between relative mt-4">
          <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-px bg-outline-variant z-0"></div>

          <div
            className="absolute left-0 top-1/2 -translate-y-1/2 h-px bg-primary z-0 shadow-lg transition-all duration-300"
            style={{
              width: `${progressPercentage}%`,
              boxShadow: "0 0 8px rgba(168, 232, 255, 0.8)",
            }}
          ></div>

          {stages.map((stage, index) => (
            <div
              key={index}
              className="relative z-10 flex flex-col items-center gap-1"
            >
              <div
                className={`w-4 h-4 rounded-sm border flex items-center justify-center transition-all ${
                  stage.completed
                    ? "bg-primary border-primary"
                    : stage.active
                      ? "bg-surface border-primary ring-2 ring-primary/50 animate-pulse"
                      : "bg-surface border-outline-variant"
                }`}
              >
                {stage.completed && (
                  <span className="material-symbols-outlined text-on-primary text-xs font-bold">
                    check
                  </span>
                )}
                {stage.active && <div className="w-2 h-2 bg-primary rounded-sm"></div>}
              </div>
              <span className="text-xs font-bold tracking-widest font-mono uppercase absolute -bottom-6 whitespace-nowrap text-on-surface-variant">
                {stage.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
