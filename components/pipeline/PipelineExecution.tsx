"use client";

export type PipelineStageStatus = "completed" | "active" | "pending";

export interface PipelineStage {
  id: number;
  name: string;
  status: PipelineStageStatus;
  progress: number;
  time: string;
  icon: string;
  description?: string;
}

type PipelineExecutionProps = {
  stages?: PipelineStage[];
};

const defaultStages: PipelineStage[] = [
  {
    id: 1,
    name: "Load Source Code",
    status: "completed",
    progress: 100,
    time: "1.2s",
    icon: "check",
  },
  {
    id: 2,
    name: "Code Pattern Scan",
    status: "completed",
    progress: 100,
    time: "4.8s",
    icon: "check",
  },
  {
    id: 3,
    name: "Dependency Check",
    status: "completed",
    progress: 100,
    time: "2.1s",
    icon: "check",
  },
  {
    id: 4,
    name: "AI Analysis",
    status: "active",
    progress: 64,
    time: "RUNNING... 64%",
    icon: "memory",
    description: "Processing module: auth_controller.js | Vectors: 14,021",
  },
  {
    id: 5,
    name: "Automated Patch Engine",
    status: "pending",
    progress: 0,
    time: "PENDING",
    icon: "build",
  },
  {
    id: 6,
    name: "Integrity Verification",
    status: "pending",
    progress: 0,
    time: "PENDING",
    icon: "fact_check",
  },
];

export function PipelineExecution({ stages = defaultStages }: PipelineExecutionProps) {
  return (
    <div className="flex-[1.15] flex flex-col gap-1 min-w-0">
      <h3 className="text-xs font-bold tracking-widest font-mono text-on-surface-variant mb-2 uppercase border-b border-outline-variant pb-2">
        Pipeline Execution
      </h3>

      {stages.map((stage) => {
        const isCompleted = stage.status === "completed";
        const isActive = stage.status === "active";

        return (
          <div
            key={stage.id}
            className={`border p-3 flex items-center gap-4 rounded relative overflow-hidden transition-all ${
              isCompleted
                ? "bg-surface-container-low border-outline-variant opacity-70"
                : isActive
                  ? "bg-surface-container border-primary ring-1 ring-primary/30 shadow-[inset_0_0_15px_rgba(0,212,255,0.15)] pulse-active"
                  : "bg-surface-container-lowest border-outline-variant/50 opacity-50"
            }`}
          >
            {/* Animated scanline on active stage */}
            {isActive && (
              <div className="absolute inset-0 bg-gradient-to-b from-transparent via-primary/5 to-transparent h-full w-full -translate-y-full animate-[scrollUp_3s_linear_infinite]"></div>
            )}

            {/* Icon Circle */}
            <div
              className={`h-8 w-8 rounded-full border flex items-center justify-center shrink-0 relative z-10 ${
                isCompleted
                  ? "bg-secondary-fixed-dim/20 border-secondary-fixed-dim"
                  : isActive
                    ? "bg-primary/20 border-primary"
                    : "bg-transparent border-outline-variant"
              }`}
            >
              <span
                className={`material-symbols-outlined text-base ${
                  isCompleted
                    ? "text-secondary-fixed-dim"
                    : isActive
                      ? "text-primary animate-spin"
                      : "text-outline-variant"
                }`}
                style={isActive ? { animationDuration: "3s" } : undefined}
              >
                {stage.icon}
              </span>
            </div>

            {/* Content */}
            <div className="flex-1 relative z-10">
              <div className="flex justify-between items-end mb-1">
                <span
                  className={`text-base font-semibold font-mono ${
                    isCompleted
                      ? "text-on-surface"
                      : isActive
                        ? "text-primary font-bold"
                        : "text-outline-variant"
                  }`}
                >
                  {stage.name}
                </span>
                <span
                  className={`text-xs font-mono ${
                    isCompleted
                      ? "text-secondary-fixed-dim"
                      : isActive
                        ? "text-primary animate-pulse"
                        : "text-outline-variant"
                  }`}
                >
                  {stage.time}
                </span>
              </div>

              {/* Progress Bar */}
              <div className="h-1 w-full bg-surface-variant overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isCompleted
                      ? "bg-secondary-fixed-dim"
                      : isActive
                        ? "bg-primary shadow-[0_0_8px_rgba(0,212,255,0.8)]"
                        : "bg-transparent"
                  }`}
                  style={{
                    width: `${stage.progress}%`,
                  }}
                >
                  {isActive && (
                    <div className="absolute right-0 top-0 bottom-0 w-4 bg-white/50 blur-[2px]"></div>
                  )}
                </div>
              </div>

              {/* Description for active stage */}
              {stage.description && (
                <div className="mt-2 text-xs font-mono text-on-surface-variant">
                  Processing module: <span className="text-primary-fixed font-bold">{stage.description}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
