"use client";

export function ResultsSummary() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-outline-variant border border-outline-variant w-full">
      {/* Risk Score */}
      <div className="bg-surface-container p-3 flex flex-col justify-between">
        <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">
          Risk Score
        </div>
        <div className="font-mono text-display-md font-bold text-error mt-2 flex items-baseline gap-1">
          84<span className="text-sm text-error/50">/100</span>
        </div>
        <div className="w-full h-1 bg-surface mt-2 flex">
          <div
            className="h-full bg-error shadow-[0_0_8px_rgba(255,180,171,0.5)]"
            style={{ width: "84%" }}
          ></div>
        </div>
      </div>

      {/* Issues Detected */}
      <div className="bg-surface-container p-3 flex flex-col justify-between">
        <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">
          Issues Detected
        </div>
        <div className="font-mono text-display-md font-bold text-on-surface mt-2">
          12
        </div>
        <div className="flex gap-1 mt-2">
          <span className="w-2 h-2 bg-error"></span>
          <span className="w-2 h-2 bg-error"></span>
          <span className="w-2 h-2 bg-error"></span>
          <span className="w-2 h-2 bg-primary"></span>
          <span className="w-2 h-2 bg-primary"></span>
        </div>
      </div>

      {/* Auto-Patches Status */}
      <div className="bg-surface-container p-3 flex flex-col justify-between">
        <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">
          Auto-Patches Status
        </div>
        <div className="font-mono text-display-md font-bold text-secondary mt-2">
          9{" "}
          <span className="text-sm text-secondary/70 font-normal">
            Available
          </span>
        </div>
        <div className="flex items-center gap-1 mt-2 text-secondary font-mono text-xs font-bold">
          <span className="material-symbols-outlined text-sm">check_circle</span>
          Ready for deploy
        </div>
      </div>

      {/* Scan Duration */}
      <div className="bg-surface-container p-3 flex flex-col justify-between">
        <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">
          Scan Duration
        </div>
        <div className="font-mono text-display-md font-bold text-on-surface-variant mt-2">
          02:41.3s
        </div>
        <div className="flex items-center gap-1 mt-2 text-outline font-mono text-xs font-bold">
          <span className="material-symbols-outlined text-sm">speed</span>
          Optimized Execution
        </div>
      </div>
    </div>
  );
}
