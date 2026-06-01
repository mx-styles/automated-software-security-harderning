"use client";

export interface RecentScanEntry {
  taskId: string;
  createdAt: string;
  status: string;
  targetPath: string | null;
  totalIssues: number;
  bySeverity: Record<string, number>;
}

interface RecentScansTableProps {
  scans: RecentScanEntry[];
  loading?: boolean;
  onSelectScan?: (taskId: string) => void;
}

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  });
}

function getStatusDisplay(status: string, totalIssues: number) {
  if (status === "running" || status === "pending") {
    return {
      label: status.toUpperCase(),
      color: "bg-primary/10 border-primary/20 text-primary",
    };
  }

  if (status === "failed") {
    return {
      label: "FAILED",
      color: "bg-error/10 border-error/20 text-error",
    };
  }

  if (status === "cancelled") {
    return {
      label: "CANCELLED",
      color: "bg-outline/10 border-outline/20 text-outline",
    };
  }

  if (totalIssues === 0) {
    return {
      label: "SECURE",
      color: "bg-secondary-container/10 border-secondary-container/20 text-secondary-container",
    };
  }

  if (totalIssues > 5) {
    return {
      label: "FAILED",
      color: "bg-error/10 border-error/20 text-error",
    };
  }

  return {
    label: "WARNING",
    color: "bg-tertiary-container/10 border-tertiary-container/20 text-tertiary-container",
  };
}

function getIssueColor(totalIssues: number): string {
  if (totalIssues === 0) return "text-outline";
  if (totalIssues > 5) return "text-error";
  return "text-tertiary-container";
}

export function RecentScansTable({ scans, loading, onSelectScan }: RecentScansTableProps) {
  return (
    <div className="xl:col-span-2 border border-outline-variant bg-surface flex flex-col">
      <div className="px-3 py-2 border-b border-outline-variant bg-surface-container-highest">
        <span className="text-xs font-bold tracking-widest font-mono text-on-surface uppercase">
          RECENT SCANS
        </span>
      </div>
      <div className="overflow-x-auto flex-1">
        {loading ? (
          <div className="p-6 flex items-center justify-center">
            <span className="text-xs font-mono text-outline">Loading scan history...</span>
          </div>
        ) : scans.length === 0 ? (
          <div className="p-6 flex items-center justify-center">
            <span className="text-xs font-mono text-outline">
              No scans recorded yet. Start a scan to see results here.
            </span>
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-96">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                <th className="py-2 px-4 text-xs font-bold tracking-widest font-mono text-on-surface-variant uppercase font-normal">
                  TIMESTAMP
                </th>
                <th className="py-2 px-4 text-xs font-bold tracking-widest font-mono text-on-surface-variant uppercase font-normal">
                  TARGET PATH
                </th>
                <th className="py-2 px-4 text-xs font-bold tracking-widest font-mono text-on-surface-variant uppercase font-normal">
                  STATUS
                </th>
                <th className="py-2 px-4 text-xs font-bold tracking-widest font-mono text-on-surface-variant uppercase font-normal text-right">
                  ISSUES
                </th>
              </tr>
            </thead>
            <tbody className="font-mono text-xs">
              {scans.map((scan, index) => {
                const statusDisplay = getStatusDisplay(scan.status, scan.totalIssues);
                const issueColor = getIssueColor(scan.totalIssues);

                return (
                  <tr
                    key={scan.taskId}
                    onClick={() => onSelectScan?.(scan.taskId)}
                    className={`border-b border-outline-variant/50 hover:bg-surface-variant/30 transition-colors cursor-pointer ${
                      index % 2 === 1 ? "bg-surface-container-lowest/50" : ""
                    }`}
                  >
                    <td className="py-3 px-4 text-outline">
                      {formatTimestamp(scan.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-on-surface truncate max-w-xs" title={scan.targetPath ?? scan.taskId}>
                      {scan.targetPath ?? scan.taskId}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border ${statusDisplay.color}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current"></span>{" "}
                        {statusDisplay.label}
                      </span>
                    </td>
                    <td className={`py-3 px-4 text-right font-bold ${issueColor}`}>
                      {scan.totalIssues}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
