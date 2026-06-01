"use client";

interface SeverityThresholdProps {
  selectedLevel: string;
  onSelect: (level: string) => void;
}

const severityLevels = [
  { id: "low", label: "LOW", color: "text-on-surface-variant" },
  { id: "medium", label: "MED", color: "text-primary", isSelected: true },
  { id: "high", label: "HIGH", color: "text-on-surface-variant" },
  { id: "critical", label: "CRIT", color: "text-error" },
];

export function SeverityThreshold({
  selectedLevel,
  onSelect,
}: SeverityThresholdProps) {
  return (
    <section className="border border-outline-variant bg-surface-container-low flex flex-col">
      {/* Header */}
      <div className="border-b border-outline-variant bg-surface-container p-3">
        <h3 className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase flex items-center gap-2">
          <span className="material-symbols-outlined text-base text-primary">
            warning
          </span>
          SEVERITY THRESHOLD
        </h3>
      </div>

      {/* Content */}
      <div className="p-3 flex flex-col gap-3">
        <p className="text-xs text-on-surface-variant">
          Minimum severity level to flag in final report.
        </p>

        {/* Button Group */}
        <div className="flex w-full font-mono text-xs font-bold">
          {severityLevels.map((level, index) => (
            <button
              key={level.id}
              onClick={() => onSelect(level.id)}
              className={`flex-1 py-2 text-center border transition-all ${
                selectedLevel === level.id
                  ? "bg-primary-container/20 text-primary border-primary shadow-[inset_0_0_8px_rgba(0,212,255,0.3)]"
                  : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-variant border-outline-variant"
              } ${index === 0 ? "" : "border-l-0"}`}
            >
              {level.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
