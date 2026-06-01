"use client";

export interface MetricsData {
  totalScans: number;
  totalIssues: number;
  actionRequired: number;
  patchesApplied: number;
  patchesTotal: number;
  criticalAlerts: number;
}

interface MetricsCardsProps {
  metrics: MetricsData | null;
  loading?: boolean;
}

export function MetricsCards({ metrics, loading }: MetricsCardsProps) {
  const patchPercentage =
    metrics && metrics.patchesTotal > 0
      ? ((metrics.patchesApplied / metrics.patchesTotal) * 100).toFixed(1)
      : "0.0";

  const items = [
    {
      label: "TOTAL SCANS",
      value: loading ? "---" : metrics ? metrics.totalScans.toLocaleString() : "0",
      detail: loading ? "Loading..." : metrics ? `${metrics.totalScans} total scans recorded` : "No scans yet",
      icon: "radar",
      color: "text-primary",
      bgColor: "bg-primary",
    },
    {
      label: "ISSUES FOUND",
      value: loading ? "---" : metrics ? metrics.totalIssues.toLocaleString() : "0",
      detail: loading
        ? "Loading..."
        : metrics && metrics.actionRequired > 0
          ? `Action required on ${metrics.actionRequired}`
          : "No action required",
      icon: "bug_report",
      color: "text-error",
      bgColor: "bg-error",
    },
    {
      label: "PATCHES APPLIED",
      value: loading ? "---" : metrics && metrics.patchesTotal > 0 ? `${patchPercentage}%` : "N/A",
      detail: loading
        ? "Loading..."
        : metrics && metrics.patchesTotal > 0
          ? `${metrics.patchesApplied}/${metrics.patchesTotal} patches applied`
          : "No patches generated",
      icon: "healing",
      color: "text-secondary-container",
      bgColor: "bg-secondary-container",
    },
    {
      label: "CRITICAL ALERTS",
      value: loading ? "---" : metrics ? String(metrics.criticalAlerts).padStart(2, "0") : "00",
      detail: loading
        ? "Loading..."
        : metrics && metrics.criticalAlerts > 0
          ? "Awaiting manual review"
          : "No critical issues",
      icon: "warning",
      color: "text-error",
      bgColor: "bg-error",
      animate: metrics ? metrics.criticalAlerts > 0 : false,
    },
  ];

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {items.map((metric, index) => (
        <div
          key={index}
          className="bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-3 relative overflow-hidden group"
        >
          <div
            className={`absolute inset-0 ${metric.bgColor} opacity-0 group-hover:opacity-5 transition-opacity duration-300`}
          ></div>
          <div className="flex justify-between items-start relative z-10">
            <span className="text-xs font-bold tracking-widest font-mono text-on-surface-variant uppercase">
              {metric.label}
            </span>
            <span
              className={`material-symbols-outlined text-outline text-lg ${metric.animate ? "animate-pulse" : ""}`}
            >
              {metric.icon}
            </span>
          </div>
          <div className={`font-mono text-2xl font-bold ${metric.color}`}>
            {metric.value}
          </div>
          <div className="text-xs font-mono text-outline">
            {metric.detail}
          </div>
        </div>
      ))}
    </section>
  );
}
