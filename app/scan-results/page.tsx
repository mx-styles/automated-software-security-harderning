"use client";

import { useMemo, useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { Header } from "@/components/Header";
import { ResultsSummary } from "@/components/scan-results/ResultsSummary";
import { IssuesList } from "@/components/scan-results/IssuesList";
import { IssueInspector } from "@/components/scan-results/IssueInspector";

interface Issue {
  id: string;
  title: string;
  severity: "critical" | "warning";
  cwe: string;
  description: string;
  location: string | null;
  filePath?: string | null;
  line?: number | null;
  isActive: boolean;
}

interface ScanReportIssue {
  id: string;
  source: "semgrep" | "dependency-check";
  severity: "critical" | "high" | "medium" | "low" | "info";
  title: string;
  description: string;
  filePath: string | null;
  line: number | null;
  endLine: number | null;
  cwe: string[];
  references: string[];
}

interface ScanReport {
  targetPath: string;
  summary: {
    totalIssues: number;
    bySeverity: Record<"critical" | "high" | "medium" | "low" | "info", number>;
    bySource: Record<"semgrep" | "dependency-check", number>;
  };
  semgrep: { issues: ScanReportIssue[] };
  dependencyCheck: { issues: ScanReportIssue[] };
}

function mapSeverity(severity: ScanReportIssue["severity"]): "critical" | "warning" {
  return severity === "critical" || severity === "high" ? "critical" : "warning";
}

function splitSemgrepCwe(rawCwe: string) {
  const separatorIndex = rawCwe.indexOf(":");

  if (separatorIndex === -1) {
    return {
      cwe: rawCwe,
      title: rawCwe,
    };
  }

  return {
    cwe: rawCwe.slice(0, separatorIndex).trim(),
    title: rawCwe.slice(separatorIndex + 1).trim(),
  };
}

function formatIssueLocation(issue: ScanReportIssue) {
  if (issue.source === "dependency-check") {
    return issue.filePath ?? null;
  }

  const locationParts = [issue.filePath, issue.line ? `line ${issue.line}` : null].filter(Boolean);

  return locationParts.length ? `Location: ${locationParts.join(":")}` : null;
}

function loadStoredScanReport() {
  if (typeof window === "undefined") {
    return null;
  }

  const storedReport = window.sessionStorage.getItem("latest-scan-result");

  if (!storedReport) {
    return null;
  }

  try {
    return JSON.parse(storedReport) as ScanReport;
  } catch {
    return null;
  }
}

export default function ScanResultsPage() {
  const [selectedIssueId, setSelectedIssueId] = useState("");
  const [filterLevel, setFilterLevel] = useState<"all" | "critical" | "warning">(
    "all"
  );
  const [scanReport] = useState<ScanReport | null>(() => loadStoredScanReport());

  const scannedIssues = useMemo<Issue[]>(() => {
    if (!scanReport) {
      return [];
    }

    return [...scanReport.semgrep.issues, ...scanReport.dependencyCheck.issues].map((issue, index) => {
      const primaryCwe = issue.cwe[0] ?? "CWE-000";
      const cweParts = issue.source === "semgrep"
        ? splitSemgrepCwe(primaryCwe)
        : { cwe: primaryCwe, title: issue.title };

      return {
        id: issue.id || String(index + 1),
        title: cweParts.title,
        severity: mapSeverity(issue.severity),
        cwe: cweParts.cwe,
        description: issue.description,
        location: formatIssueLocation(issue),
        filePath: issue.filePath ?? null,
        line: issue.line ?? null,
        isActive: index === 0,
      };
    });
  }, [scanReport]);

  const selectedIssue = scannedIssues.find((i) => i.id === selectedIssueId) ?? scannedIssues[0];
  const activeSelectedIssueId = selectedIssue?.id ?? "";

  const filteredIssues =
    filterLevel === "all"
      ? scannedIssues
      : scannedIssues.filter((i) => i.severity === filterLevel);

  const hasScanData = Boolean(scanReport && scannedIssues.length > 0);

  return (
    <div className="flex flex-col h-screen w-screen bg-surface overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar activePage="results" />
        <main className="flex-1 flex flex-col min-w-0 h-full relative z-10">
          <div className="flex-1 overflow-y-auto p-6 bg-background flex flex-col gap-6">
            {/* Page Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end border-b border-outline-variant pb-4 gap-4">
              <div className="flex flex-col">
                <h1 className="font-mono text-display-lg font-bold tracking-tight text-on-surface uppercase">
                  SCAN RESULTS
                </h1>
                <p className="font-mono text-xs text-on-surface-variant mt-1 flex items-center gap-2">
                  <span className="material-symbols-outlined text-base">
                    folder_open
                  </span>
                  {scanReport?.targetPath ?? "/opt/core/src/auth.c"}
                  <span className="text-outline mx-2">|</span>
                  <span className="material-symbols-outlined text-base">
                    schedule
                  </span>
                  {scanReport ? "Latest scan" : "2024-05-18T14:32:01Z"}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-3 shrink-0">
                <button className="border border-outline-variant text-on-surface px-4 py-2 hover:bg-surface-variant font-mono text-xs font-bold tracking-widest transition-colors duration-150 rounded flex items-center gap-2">
                  <span className="material-symbols-outlined text-lg">
                    download
                  </span>
                  DOWNLOAD REPORT
                </button>
                <button className="bg-primary text-on-primary px-4 py-2 font-mono text-xs font-bold tracking-widest hover:bg-primary-fixed-dim transition-colors duration-150 rounded flex items-center gap-2 shadow-[inset_0_0_8px_rgba(0,0,0,0.3)]">
                  <span className="material-symbols-outlined text-lg">
                    replay
                  </span>
                  RUN AGAIN
                </button>
              </div>
            </div>

            {/* Executive Summary */}
            {hasScanData ? (
              <ResultsSummary />
            ) : (
              <div className="bg-surface-container border border-outline-variant p-6 text-on-surface-variant">
                No scan results are available yet. Start a scan to populate findings.
              </div>
            )}

            {/* Two-Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 min-h-96">
              {/* Issues List */}
              {hasScanData ? (
                <IssuesList
                  issues={filteredIssues}
                  selectedIssueId={activeSelectedIssueId}
                  onSelectIssue={setSelectedIssueId}
                  filterLevel={filterLevel}
                  onFilterChange={setFilterLevel}
                />
              ) : (
                <div className="lg:col-span-7 bg-surface-container border border-outline-variant p-6 text-on-surface-variant">
                  Findings are cleared when a new scan starts. Run a scan to see live issues here.
                </div>
              )}

              {/* Issue Inspector */}
              {selectedIssue && hasScanData && (
                <IssueInspector key={selectedIssue.id} issue={selectedIssue} />
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
