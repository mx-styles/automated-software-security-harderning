"use client";

import { useState } from "react";

interface AnalysisOption {
  id: string;
  label: string;
  description: string;
  enabled: boolean;
}

export function AnalysisParameters() {
  const [options, setOptions] = useState<AnalysisOption[]>([
    {
      id: "pattern",
      label: "Code Pattern Detection",
      description: "Identify known vulnerability signatures",
      enabled: true,
    },
    {
      id: "dependency",
      label: "Dependency Check",
      description: "Scan third-party libraries for CVEs",
      enabled: true,
    },
    {
      id: "ai-fix",
      label: "AI Fix Suggestions",
      description: "Generate automated remediation code",
      enabled: false,
    },
    {
      id: "sast",
      label: "Generate Report",
      description: "Intensive static application analysis",
      enabled: false,
    },
  ]);

  const handleToggle = (id: string) => {
    setOptions(
      options.map((opt) =>
        opt.id === id ? { ...opt, enabled: !opt.enabled } : opt
      )
    );
  };

  return (
    <section className="border border-outline-variant bg-surface-container-low flex flex-col">
      {/* Header */}
      <div className="border-b border-outline-variant bg-surface-container p-3">
        <h3 className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase flex items-center gap-2">
          <span className="material-symbols-outlined text-base text-primary">
            tune
          </span>
          ANALYSIS PARAMETERS
        </h3>
      </div>

      {/* Options Grid */}
      <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
        {options.map((option) => (
          <label
            key={option.id}
            className="flex items-start justify-between gap-3 p-3 border border-outline-variant bg-surface-container-lowest hover:border-primary/50 transition-colors cursor-pointer group"
          >
            <div className="flex flex-col gap-1 flex-1">
              <span className="text-sm font-semibold text-on-surface group-hover:text-primary transition-colors">
                {option.label}
              </span>
              <span className="text-xs text-on-surface-variant">
                {option.description}
              </span>
            </div>

            {/* Toggle Switch */}
            <div className="relative w-10 h-5 shrink-0">
              <input
                type="checkbox"
                checked={option.enabled}
                onChange={() => handleToggle(option.id)}
                className="absolute w-5 h-5 rounded-full bg-surface border-2 border-outline-variant appearance-none cursor-pointer z-10 transition-all duration-200"
                style={{
                  left: option.enabled ? "20px" : "0px",
                  borderColor: option.enabled ? "#a8e8ff" : undefined,
                  backgroundColor: option.enabled ? "#1e2023" : undefined,
                }}
              />
              <div
                className="absolute w-full h-full rounded-full bg-surface-variant border border-outline-variant transition-colors duration-200"
                style={{
                  backgroundColor: option.enabled ? "#a8e8ff" : undefined,
                }}
              />
            </div>
          </label>
        ))}
      </div>
    </section>
  );
}
