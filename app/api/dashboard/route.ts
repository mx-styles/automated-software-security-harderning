import { NextResponse } from "next/server";
import { loadLatestScanResult, type WorkspaceScanResult, type ScanIssue } from "@/lib/scan";
import { loadLatestPatchQueue, type PatchQueue } from "@/lib/patch";
import {
  loadTask,
  loadRegistry,
  loadLatestRunningTask,
  loadPhaseTransitions,
  type PhaseTransition,
} from "@/lib/task-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RegistryEntry {
  taskId: string;
  taskType: string;
  createdAt: string;
}

interface RecentScan {
  taskId: string;
  createdAt: string;
  status: string;
  targetPath: string | null;
  totalIssues: number;
  bySeverity: Record<string, number>;
}

interface VulnerabilityCategory {
  label: string;
  count: number;
  percentage: number;
}

interface ActiveTask {
  taskId: string;
  taskType: string;
  createdAt: string;
  targetPath: string | null;
  phases: PhaseTransition[];
}

interface DashboardData {
  metrics: {
    totalScans: number;
    totalIssues: number;
    actionRequired: number;
    patchesApplied: number;
    patchesTotal: number;
    criticalAlerts: number;
  };
  recentScans: RecentScan[];
  vulnerabilities: VulnerabilityCategory[];
  activeTask: ActiveTask | null;
  scanResult: WorkspaceScanResult | null;
}

function classifyIssue(issue: ScanIssue): string {
  const title = issue.title.toLowerCase();
  const cweList = issue.cwe.map((c) => c.toLowerCase());

  if (
    cweList.some((c) => c.includes("79") || c.includes("89") || c.includes("94")) ||
    title.includes("injection") ||
    title.includes("xss") ||
    title.includes("sql")
  ) {
    return "Injection (SQL/XSS)";
  }

  if (
    cweList.some((c) => c.includes("287") || c.includes("306") || c.includes("798")) ||
    title.includes("auth") ||
    title.includes("credential") ||
    title.includes("secret") ||
    title.includes("hardcoded")
  ) {
    return "Authentication";
  }

  if (
    issue.source === "dependency-check" ||
    cweList.some((c) => c.includes("1104") || c.includes("829")) ||
    title.includes("dependency") ||
    title.includes("cve")
  ) {
    return "Dependency Chain";
  }

  if (
    cweList.some((c) => c.includes("16") || c.includes("611") || c.includes("614")) ||
    title.includes("config") ||
    title.includes("missing") ||
    title.includes("integrity")
  ) {
    return "Misconfiguration";
  }

  return "Other";
}

function buildVulnerabilityBreakdown(issues: ScanIssue[]): VulnerabilityCategory[] {
  const counts: Record<string, number> = {};

  for (const issue of issues) {
    const category = classifyIssue(issue);
    counts[category] = (counts[category] ?? 0) + 1;
  }

  const total = Math.max(1, Object.values(counts).reduce((a, b) => a + b, 0));

  return Object.entries(counts)
    .map(([label, count]) => ({
      label,
      count,
      percentage: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count);
}

export async function GET() {
  try {
    const [scanResult, patchQueueResult, registry, activeScanTask] = await Promise.all([
      loadLatestScanResult(),
      loadLatestPatchQueue().catch(() => null),
      loadRegistry(),
      loadLatestRunningTask("scan"),
    ]);

    const patchQueue = (patchQueueResult as PatchQueue) ?? null;
    const registryEntries = (registry ?? []) as RegistryEntry[];
    const scanEntries = registryEntries.filter((e) => e.taskType === "scan");

    const recentTasks: RecentScan[] = [];
    const recentIds = scanEntries.slice(-10).reverse();

    for (const entry of recentIds) {
      const task = await loadTask(entry.taskId);

      if (!task) continue;

      let totalIssues = 0;
      let bySeverity: Record<string, number> = {};
      let targetPath: string | null = task.projectPath;

      if (task.scanResultPath) {
        try {
          const fs = await import("node:fs/promises");
          const contents = await fs.readFile(task.scanResultPath, "utf8");
          const result = JSON.parse(contents) as WorkspaceScanResult;
          totalIssues = result.summary.totalIssues;
          bySeverity = result.summary.bySeverity;
          targetPath = result.targetPath;
        } catch {
          // ignore
        }
      }

      recentTasks.push({
        taskId: task.taskId,
        createdAt: task.createdAt,
        status: task.status,
        targetPath,
        totalIssues,
        bySeverity,
      });
    }

    const allIssues = scanResult
      ? [...scanResult.semgrep.issues, ...scanResult.dependencyCheck.issues]
      : [];

    const totalScans = scanEntries.length;
    const totalIssues = scanResult?.summary.totalIssues ?? 0;
    const criticalAlerts = scanResult?.summary.bySeverity.critical ?? 0;
    const actionRequired =
      (scanResult?.summary.bySeverity.critical ?? 0) +
      (scanResult?.summary.bySeverity.high ?? 0);

    const patchesTotal = patchQueue?.patches.length ?? 0;
    const patchesApplied =
      patchQueue?.patches.filter((p) => p.status === "Applied").length ?? 0;

    let activeTask: ActiveTask | null = null;

    if (activeScanTask) {
      const phases = await loadPhaseTransitions(activeScanTask.taskId);
      activeTask = {
        taskId: activeScanTask.taskId,
        taskType: activeScanTask.taskType,
        createdAt: activeScanTask.createdAt,
        targetPath: activeScanTask.projectPath,
        phases,
      };
    }

    const data: DashboardData = {
      metrics: {
        totalScans,
        totalIssues,
        actionRequired,
        patchesApplied,
        patchesTotal,
        criticalAlerts,
      },
      recentScans: recentTasks,
      vulnerabilities: buildVulnerabilityBreakdown(allIssues),
      activeTask,
      scanResult,
    };

    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load dashboard data";

    return NextResponse.json(
      { error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
