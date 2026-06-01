"use client";

interface Issue {
  id: string;
  title: string;
  severity: "critical" | "warning";
  cwe: string;
  description: string;
  location: string | null;
  isActive: boolean;
}

interface IssuesListProps {
  issues: Issue[];
  selectedIssueId: string;
  onSelectIssue: (id: string) => void;
  filterLevel: "all" | "critical" | "warning";
  onFilterChange: (level: "all" | "critical" | "warning") => void;
}

export function IssuesList({
  issues,
  selectedIssueId,
  onSelectIssue,
  filterLevel,
  onFilterChange,
}: IssuesListProps) {
  const criticalCount = issues.filter((i) => i.severity === "critical").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;

  return (
    <div className="lg:col-span-7 bg-surface-container border border-outline-variant flex flex-col overflow-hidden">
      {/* Panel Header */}
      <div className="p-3 border-b border-outline-variant bg-surface-container-high flex justify-between items-center shrink-0 flex-wrap gap-3">
        <span className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase">
          Filterable Issues
        </span>
        <div className="flex gap-2">
          <button
            onClick={() => onFilterChange("all")}
            className={`px-2 py-1 text-xs font-mono font-bold uppercase rounded transition-colors ${
              filterLevel === "all"
                ? "bg-surface-variant border border-outline-variant text-on-surface"
                : "bg-surface border border-outline-variant text-on-surface-variant hover:bg-surface-variant"
            }`}
          >
            ALL
          </button>
          <button
            onClick={() => onFilterChange("critical")}
            className={`px-2 py-1 text-xs font-mono font-bold uppercase rounded transition-colors ${
              filterLevel === "critical"
                ? "bg-error/10 border border-error text-error shadow-[inset_0_0_4px_rgba(255,180,171,0.2)]"
                : "bg-surface border border-outline-variant text-on-surface-variant hover:bg-surface-variant"
            }`}
          >
            CRITICAL ({criticalCount})
          </button>
          <button
            onClick={() => onFilterChange("warning")}
            className={`px-2 py-1 text-xs font-mono font-bold uppercase rounded transition-colors ${
              filterLevel === "warning"
                ? "bg-primary/10 border border-primary text-primary"
                : "bg-surface border border-outline-variant text-on-surface-variant hover:bg-surface-variant"
            }`}
          >
            WARN ({warningCount})
          </button>
        </div>
      </div>

      {/* Issues List Scrollable */}
      <div className="flex-1 overflow-y-auto">
        {issues.map((issue) => (
          <div
            key={issue.id}
            onClick={() => onSelectIssue(issue.id)}
            className={`border-b border-outline-variant p-3 cursor-pointer transition-all group ${
              selectedIssueId === issue.id
                ? `bg-surface border-l-2 border-l-${issue.severity === "critical" ? "error" : "primary"}`
                : `bg-surface-container hover:bg-surface-variant/50 border-l-2 border-l-transparent`
            }`}
          >
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-3 flex-1">
                <div
                  className={`${issue.severity === "critical" ? "bg-error/10 border-error" : "bg-primary/10 border-primary"} p-1 rounded border flex items-center justify-center shrink-0`}
                >
                  <span
                    className={`material-symbols-outlined text-lg ${issue.severity === "critical" ? "text-error" : "text-primary"}`}
                  >
                    {issue.severity === "critical" ? "gpp_bad" : "warning"}
                  </span>
                </div>
                <h3 className="font-mono text-sm font-bold text-on-surface group-hover:text-primary transition-colors">
                  {issue.title}
                </h3>
              </div>
              <span
                className={`font-mono text-xs px-1 py-0.5 border rounded ${
                  issue.severity === "critical"
                    ? "border-error/30 bg-error/10 text-error"
                    : "border-outline-variant text-outline"
                }`}
              >
                {issue.cwe}
              </span>
            </div>
            <p className="font-body-md text-on-surface-variant text-sm pl-9">
              {issue.description}
            </p>
            {issue.location && (
              <p className="font-mono text-xs text-sky-300 pl-9 mt-1">
                {issue.location}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
