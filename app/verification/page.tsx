"use client";

import { useEffect, useReducer } from "react";
import { Sidebar } from "@/components/Sidebar";
import { Header } from "@/components/Header";

interface PatchItem {
  id: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  affectedFiles: string[];
  explanation: string;
}

interface VerificationData {
  appliedPatches: PatchItem[];
  remainingPatches: PatchItem[];
  beforeIssues: number;
  afterIssues: number;
  totalPatches: number;
  appliedCount: number;
  remainingCount: number;
}

interface State {
  data: VerificationData | null;
  loading: boolean;
  error: string | null;
}

type Action =
  | { type: "FETCH_SUCCESS"; payload: VerificationData }
  | { type: "FETCH_ERROR"; payload: string }
  | { type: "INIT" };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "INIT":
      return { ...state, loading: true, error: null };
    case "FETCH_SUCCESS":
      return { data: action.payload, loading: false, error: null };
    case "FETCH_ERROR":
      return { ...state, loading: false, error: action.payload };
    default:
      return state;
  }
}

function SummaryCard({
  label,
  value,
  detail,
  badge,
  accent = "primary",
}: {
  label: string;
  value: string;
  detail: string;
  badge: string;
  accent?: "primary" | "secondary";
}) {
  const accentClass = accent === "primary" ? "text-primary" : "text-secondary";

  return (
    <div className="bg-surface-container border border-outline-variant p-panel-padding flex flex-col gap-2 min-h-[112px]">
      <div className="flex items-center justify-between gap-3">
        <span className="font-data-mono text-[11px] tracking-[0.24em] uppercase text-on-surface-variant">
          {label}
        </span>
        <span className="font-data-mono text-[10px] px-2 py-0.5 border border-outline-variant text-outline uppercase">
          {badge}
        </span>
      </div>
      <div className="flex items-end justify-between gap-4 mt-auto">
        <div className={`font-data-mono text-display-lg font-bold ${accentClass}`}>
          {value}
        </div>
        <div className="font-data-mono text-[10px] tracking-[0.24em] uppercase text-on-surface-variant pb-2">
          {detail}
        </div>
      </div>
    </div>
  );
}

function PatchListItem({ patch, isApplied }: { patch: PatchItem; isApplied: boolean }) {
  const severityClass =
    patch.severity === "high" || patch.severity === "critical"
      ? "border-error/40 text-error bg-error/10"
      : "border-outline-variant text-outline bg-surface-variant";

  const titleClass = isApplied
    ? "font-data-mono text-data-mono text-on-surface font-bold truncate line-through opacity-70"
    : "font-data-mono text-data-mono text-on-surface font-bold truncate";

  const statusLabel = isApplied ? "APPLIED" : patch.status.toUpperCase();
  const statusClass = isApplied
    ? "text-secondary-fixed border-secondary-fixed/30 bg-secondary-fixed/10"
    : "text-on-surface-variant border-outline-variant bg-surface-variant";

  return (
    <div className="border-b border-outline-variant last:border-b-0 px-panel-padding py-4 flex items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3 mb-1">
          <h4 className={titleClass}>{patch.title}</h4>
          <span className={`font-data-mono text-[10px] px-2 py-0.5 border uppercase ${severityClass}`}>
            {patch.severity}
          </span>
        </div>
        <p className="font-data-mono text-[11px] text-on-surface-variant mb-1">
          {patch.category}
        </p>
        {patch.affectedFiles.length > 0 && (
          <p className="font-data-mono text-[10px] text-outline truncate">
            {patch.affectedFiles[0]}
          </p>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span className={`font-data-mono text-[11px] border px-2 py-0.5 rounded-sm uppercase tracking-widest ${statusClass}`}>
          {statusLabel}
        </span>
        <span className="material-symbols-outlined text-outline text-[18px]">
          chevron_right
        </span>
      </div>
    </div>
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function generatePatchHtml(patch: PatchItem, isApplied: boolean): string {
  const severityColor = patch.severity === "high" || patch.severity === "critical" ? "#ffb4ab" : "#859398";
  const statusColor = isApplied ? "#a8e8a0" : "#859398";
  const titleStyle = isApplied ? "text-decoration: line-through; opacity: 0.7;" : "";

  return `
    <div class="patch-item">
      <div class="patch-header">
        <h3 style="${titleStyle}">${escapeHtml(patch.title)}</h3>
        <span class="badge" style="background: ${severityColor}20; color: ${severityColor}; border: 1px solid ${severityColor}40;">
          ${escapeHtml(patch.severity.toUpperCase())}
        </span>
      </div>
      <div class="patch-meta">
        <p><strong>ID:</strong> ${escapeHtml(patch.id)}</p>
        <p><strong>Category:</strong> ${escapeHtml(patch.category)}</p>
        <p><strong>Status:</strong> <span style="color: ${statusColor};">${escapeHtml(patch.status)}</span></p>
        <p><strong>Affected Files:</strong> ${patch.affectedFiles.map(escapeHtml).join(", ")}</p>
      </div>
      <div class="patch-explanation">
        <strong>Explanation:</strong>
        <p>${escapeHtml(patch.explanation)}</p>
      </div>
    </div>
  `;
}

function generateReport(data: VerificationData): string {
  const timestamp = new Date().toISOString();
  const appliedHtml = data.appliedPatches.length === 0
    ? '<p class="empty">No patches have been applied yet.</p>'
    : data.appliedPatches.map((p) => generatePatchHtml(p, true)).join("");

  const remainingHtml = data.remainingPatches.length === 0
    ? '<p class="empty">All patches have been applied successfully.</p>'
    : data.remainingPatches.map((p) => generatePatchHtml(p, false)).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verification Scan Report</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: #111317;
      color: #e2e2e6;
      line-height: 1.6;
      padding: 2rem;
    }
    .container { max-width: 1200px; margin: 0 auto; }
    h1 {
      font-size: 2rem;
      margin-bottom: 0.5rem;
      color: #a8e8ff;
      border-bottom: 2px solid #333538;
      padding-bottom: 1rem;
    }
    .timestamp { color: #859398; font-size: 0.875rem; margin-bottom: 2rem; }
    h2 {
      font-size: 1.5rem;
      margin: 2rem 0 1rem;
      color: #e2e2e6;
      border-bottom: 1px solid #333538;
      padding-bottom: 0.5rem;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 1rem;
      margin: 1.5rem 0;
    }
    .summary-card {
      background: #1e2024;
      border: 1px solid #333538;
      padding: 1.5rem;
      border-radius: 4px;
    }
    .summary-card .label {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #859398;
      margin-bottom: 0.5rem;
    }
    .summary-card .value {
      font-size: 2rem;
      font-weight: bold;
      color: #a8e8ff;
    }
    .summary-card.secondary .value { color: #a8e8a0; }
    .patch-item {
      background: #1e2024;
      border: 1px solid #333538;
      padding: 1.5rem;
      margin-bottom: 1rem;
      border-radius: 4px;
    }
    .patch-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      margin-bottom: 1rem;
    }
    .patch-header h3 {
      font-size: 1.125rem;
      color: #e2e2e6;
      flex: 1;
    }
    .badge {
      font-size: 0.625rem;
      padding: 0.25rem 0.5rem;
      border-radius: 2px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      font-weight: bold;
      white-space: nowrap;
    }
    .patch-meta {
      font-size: 0.875rem;
      color: #859398;
      margin-bottom: 1rem;
    }
    .patch-meta p { margin-bottom: 0.25rem; }
    .patch-meta strong { color: #e2e2e6; }
    .patch-explanation {
      font-size: 0.875rem;
      color: #859398;
      background: #111317;
      padding: 1rem;
      border-radius: 2px;
      border-left: 3px solid #333538;
    }
    .patch-explanation strong { color: #e2e2e6; display: block; margin-bottom: 0.5rem; }
    .patch-explanation p { margin-top: 0.5rem; }
    .empty {
      text-align: center;
      padding: 2rem;
      color: #859398;
      font-style: italic;
    }
    .section { margin-top: 2rem; }
    .section-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }
    .section-header.applied { color: #a8e8a0; }
    .section-header.remaining { color: #ffb4ab; }
    @media print {
      body { background: white; color: black; }
      .patch-item, .summary-card { background: #f5f5f5; border-color: #ddd; }
      .patch-explanation { background: #fafafa; }
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Verification Scan Report</h1>
    <p class="timestamp">Generated: ${timestamp}</p>

    <h2>Summary</h2>
    <div class="summary-grid">
      <div class="summary-card">
        <div class="label">Issues Before Patching</div>
        <div class="value">${data.beforeIssues}</div>
      </div>
      <div class="summary-card secondary">
        <div class="label">Issues After Patching</div>
        <div class="value">${data.afterIssues}</div>
      </div>
      <div class="summary-card">
        <div class="label">Total Patches</div>
        <div class="value">${data.totalPatches}</div>
      </div>
      <div class="summary-card secondary">
        <div class="label">Patches Applied</div>
        <div class="value">${data.appliedCount}</div>
      </div>
      <div class="summary-card">
        <div class="label">Patches Remaining</div>
        <div class="value">${data.remainingCount}</div>
      </div>
    </div>

    <div class="section">
      <div class="section-header applied">
        <h2>Applied Patches (${data.appliedPatches.length})</h2>
      </div>
      ${appliedHtml}
    </div>

    <div class="section">
      <div class="section-header remaining">
        <h2>Remaining Patches (${data.remainingPatches.length})</h2>
      </div>
      ${remainingHtml}
    </div>
  </div>
</body>
</html>`;
}

function downloadReport(data: VerificationData) {
  const report = generateReport(data);
  const blob = new Blob([report], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `verification-report-${new Date().toISOString().split("T")[0]}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function VerificationPage() {
  const [{ data, loading, error }, dispatch] = useReducer(reducer, {
    data: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      try {
        const response = await fetch("/api/verification");
        if (!response.ok) throw new Error("Failed to fetch verification data");
        const json = await response.json();
        if (!cancelled) dispatch({ type: "FETCH_SUCCESS", payload: json });
      } catch (err) {
        if (!cancelled) {
          dispatch({
            type: "FETCH_ERROR",
            payload: err instanceof Error ? err.message : "Unknown error",
          });
        }
      }
    }

    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const appliedPatches = data?.appliedPatches ?? [];
  const remainingPatches = data?.remainingPatches ?? [];
  const beforeIssues = data?.beforeIssues ?? 0;
  const afterIssues = data?.afterIssues ?? 0;

  return (
    <div className="flex flex-col h-screen w-screen bg-surface overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar activePage="verification" />
        <main className="flex-1 flex flex-col min-w-0 h-full relative z-10">
          <div className="flex-1 overflow-y-auto bg-background p-6 flex flex-col gap-6 pb-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end border-b border-outline-variant pb-4 gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="font-mono text-display-lg font-bold tracking-tight text-on-surface uppercase">
                  VERIFICATION SCAN
                </h1>
                <p className="font-mono text-xs text-on-surface-variant">
                  Confirming applied patches resolved identified issues.
                </p>
              </div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <span className="font-mono text-sm text-outline">Loading verification data...</span>
              </div>
            ) : error ? (
              <div className="flex items-center justify-center py-12">
                <span className="font-mono text-sm text-error">Error: {error}</span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <SummaryCard
                    badge="BEFORE PATCHING"
                    label="Issues Found"
                    value={beforeIssues.toString()}
                    detail="Total vulnerabilities"
                  />
                  <SummaryCard
                    badge="AFTER PATCHING"
                    label="Remaining Issues"
                    value={afterIssues.toString()}
                    detail={`${data?.appliedCount ?? 0} patches applied`}
                    accent="secondary"
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-0">
                  <section className="bg-surface-container border border-outline-variant flex flex-col min-h-[340px]">
                    <div className="p-panel-padding border-b border-outline-variant flex items-center justify-between gap-3">
                      <h2 className="font-data-mono text-data-mono uppercase tracking-[0.24em] text-on-surface">
                        Applied Patches <span className="text-secondary">({appliedPatches.length})</span>
                      </h2>
                      <span className="material-symbols-outlined text-secondary text-[18px]">verified</span>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                      {appliedPatches.length === 0 ? (
                        <div className="p-6 flex items-center justify-center">
                          <span className="font-mono text-xs text-outline">
                            No patches have been applied yet.
                          </span>
                        </div>
                      ) : (
                        appliedPatches.map((patch) => (
                          <PatchListItem key={patch.id} patch={patch} isApplied={true} />
                        ))
                      )}
                    </div>
                  </section>

                  <section className="bg-surface-container border border-outline-variant flex flex-col min-h-[340px]">
                    <div className="p-panel-padding border-b border-outline-variant flex items-center justify-between gap-3">
                      <h2 className="font-data-mono text-data-mono uppercase tracking-[0.24em] text-error">
                        Remaining Patches <span className="text-on-surface-variant">({remainingPatches.length})</span>
                      </h2>
                      <span className="material-symbols-outlined text-error text-[18px]">warning</span>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                      {remainingPatches.length === 0 ? (
                        <div className="p-6 flex items-center justify-center">
                          <span className="font-mono text-xs text-outline">
                            All patches have been applied successfully.
                          </span>
                        </div>
                      ) : (
                        remainingPatches.map((patch) => (
                          <PatchListItem key={patch.id} patch={patch} isApplied={false} />
                        ))
                      )}
                    </div>
                  </section>
                </div>
              </>
            )}
          </div>

          <div className="shrink-0 border-t border-outline-variant bg-surface-dim/95 backdrop-blur px-6 py-4 flex justify-end gap-3 shadow-[0_-4px_20px_rgba(0,0,0,0.4)]">
            <button
              onClick={() => data && downloadReport(data)}
              disabled={!data}
              className="border border-outline-variant text-on-surface px-4 py-2 hover:bg-surface-variant font-mono text-xs font-bold tracking-widest transition-colors duration-150 rounded flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-lg">download</span>
              DOWNLOAD FULL REPORT
            </button>
            <a
              href="/new-scan"
              className="bg-primary text-on-primary px-4 py-2 font-mono text-xs font-bold tracking-widest hover:bg-primary-fixed-dim transition-colors duration-150 rounded flex items-center gap-2 shadow-[inset_0_0_8px_rgba(0,0,0,0.3)]"
            >
              <span className="material-symbols-outlined text-lg">play_arrow</span>
              START NEW SCAN
            </a>
          </div>
        </main>
      </div>
    </div>
  );
}
