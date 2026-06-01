"use client";

interface IssueCounterProps {
  isScanning: boolean;
  onPause: () => void;
  onComplete?: () => void;
  totalIssues?: number;
  bySeverity?: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
  };
}

export function IssueCounter({ isScanning, onPause, onComplete, totalIssues = 0, bySeverity }: IssueCounterProps) {
  const critical = bySeverity?.critical ?? 0;
  const high = bySeverity?.high ?? 0;
  const medium = bySeverity?.medium ?? 0;
  const low = (bySeverity?.low ?? 0) + (bySeverity?.info ?? 0);

  return (
    <div className="absolute bottom-0 left-0 right-0 bg-surface/95 backdrop-blur-sm border-t border-outline-variant px-6 py-3 flex flex-col md:flex-row justify-between items-center gap-3 z-30 shadow-[0_-4px_20px_rgba(0,0,0,0.5)]">
      <div className="flex items-center gap-4">
        <span className="text-xs font-bold tracking-widest font-mono text-on-surface-variant uppercase">
          Issues Detected
        </span>
        <div className="h-4 w-px bg-outline-variant"></div>
        <span className="font-mono text-sm text-on-surface">
          Total: <span className="font-bold">{totalIssues}</span>
        </span>
      </div>

      {totalIssues > 0 && (
        <div className="flex gap-2">
          {critical > 0 && (
            <div className="border border-error/30 bg-error/10 px-3 py-1 flex items-center gap-2 rounded min-w-fit">
              <div className="h-2 w-2 rounded-full bg-error animate-pulse"></div>
              <span className="text-xs font-bold tracking-widest font-mono text-error uppercase">Critical</span>
              <span className="font-mono text-error font-bold ml-auto text-sm">{critical}</span>
            </div>
          )}
          {high > 0 && (
            <div className="border border-[#ff9d00]/30 bg-[#ff9d00]/10 px-3 py-1 flex items-center gap-2 rounded min-w-fit">
              <div className="h-2 w-2 rounded-full bg-[#ff9d00]"></div>
              <span className="text-xs font-bold tracking-widest font-mono text-[#ff9d00] uppercase">High</span>
              <span className="font-mono text-[#ff9d00] font-bold ml-auto text-sm">{high}</span>
            </div>
          )}
          {medium > 0 && (
            <div className="border border-[#e6deff]/30 bg-[#e6deff]/10 px-3 py-1 flex items-center gap-2 rounded min-w-fit">
              <div className="h-2 w-2 rounded-full bg-[#e6deff]"></div>
              <span className="text-xs font-bold tracking-widest font-mono text-[#e6deff] uppercase">Medium</span>
              <span className="font-mono text-[#e6deff] font-bold ml-auto text-sm">{medium}</span>
            </div>
          )}
          {low > 0 && (
            <div className="border border-outline/30 bg-surface-variant px-3 py-1 flex items-center gap-2 rounded min-w-fit">
              <div className="h-2 w-2 rounded-full bg-outline"></div>
              <span className="text-xs font-bold tracking-widest font-mono text-outline uppercase">Low</span>
              <span className="font-mono text-outline font-bold ml-auto text-sm">{low}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <button onClick={onPause} className="border border-outline-variant text-on-surface px-4 py-1.5 text-xs font-bold tracking-widest font-mono hover:bg-surface-variant transition-colors uppercase">
          {isScanning ? "Pause Scan" : "Resume Scan"}
        </button>
        {!isScanning && onComplete && (
          <button onClick={onComplete} className="bg-secondary text-on-secondary px-4 py-1.5 text-xs font-bold tracking-widest font-mono hover:bg-secondary-fixed transition-colors uppercase shadow-[inset_0_0_8px_rgba(0,0,0,0.2)]">
            View Results
          </button>
        )}
      </div>
    </div>
  );
}