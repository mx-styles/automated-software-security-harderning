import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type ScanSeverity = "critical" | "high" | "medium" | "low" | "info";

export type ScanSource = "semgrep" | "dependency-check";

export interface ScanIssue {
  id: string;
  source: ScanSource;
  severity: ScanSeverity;
  title: string;
  description: string;
  filePath: string | null;
  line: number | null;
  endLine: number | null;
  cwe: string[];
  references: string[];
}

export interface ScanToolResult {
  command: string;
  exitCode: number;
  issues: ScanIssue[];
  stderr: string;
}

export interface WorkspaceScanResult {
  targetPath: string;
  semgrep: ScanToolResult;
  dependencyCheck: ScanToolResult;
  summary: {
    totalIssues: number;
    bySeverity: Record<ScanSeverity, number>;
    bySource: Record<ScanSource, number>;
  };
}

export interface WorkspaceScanRequest {
  path?: string;
  codeChecks?: boolean;
  dependencyChecks?: boolean;
}

export interface ScanLogLine {
  time: string;
  text: string;
  type: "normal" | "section" | "warning" | "critical" | "error" | "info" | "active" | "ai";
}

export interface ScanExecutionHooks {
  onLog?: (line: ScanLogLine) => void;
  signal?: AbortSignal;
}

export async function persistScanResult(result: WorkspaceScanResult, projectPath?: string) {
  const rootPath = projectPath ? path.resolve(projectPath) : process.cwd();
  const cacheDirectory = path.join(rootPath, ".hardening", "scan-cache");

  await fs.mkdir(cacheDirectory, { recursive: true });

  const latestPath = path.join(cacheDirectory, "latest.json");
  const serialized = JSON.stringify(result, null, 2);

  await fs.writeFile(latestPath, serialized, "utf8");

  return { latestPath };
}

export async function loadLatestScanResult(projectPath?: string): Promise<WorkspaceScanResult | null> {
  const rootPath = projectPath ? path.resolve(projectPath) : process.cwd();
  const latestPath = path.join(rootPath, ".hardening", "scan-cache", "latest.json");

  try {
    const contents = await fs.readFile(latestPath, "utf8");
    return JSON.parse(contents) as WorkspaceScanResult;
  } catch {
    return null;
  }
}

const workspaceRoot = path.resolve(process.cwd());

function emitLog(hooks: ScanExecutionHooks | undefined, type: ScanLogLine["type"], text: string) {
  hooks?.onLog?.({
    time: new Date().toLocaleTimeString("en-US", { hour12: false }),
    text,
    type,
  });
}

function createLineStreamHandler(onLine?: (line: string) => void) {
  let buffered = "";

  return (chunk: string) => {
    if (!onLine) {
      return;
    }

    buffered += chunk;

    const lines = buffered.split(/\r?\n/);
    buffered = lines.pop() ?? "";

    for (const line of lines) {
      if (line.trim()) {
        onLine(line);
      }
    }
  };
}

function classifyLogLine(line: string, fallback: ScanLogLine["type"] = "normal"): ScanLogLine["type"] {
  const trimmedLine = line.trim();

  if (/^\[(?:info)\]/i.test(trimmedLine)) {
    return "info";
  }

  if (/^\[(?:warn|warning)\]/i.test(trimmedLine)) {
    return "warning";
  }

  if (/^\[(?:error|critical)\]/i.test(trimmedLine)) {
    return "error";
  }

  return fallback;
}

export function resolveWorkspaceTargetPath(inputPath?: string | null) {
  const normalizedInput = inputPath?.trim();
  const resolvedTargetPath = normalizedInput
    ? path.resolve(normalizedInput.replace(/\//g, path.sep))
    : workspaceRoot;

  return resolvedTargetPath;
}

function runCommand(
  command: string,
  args: string[],
  cwd: string,
  hooks?: {
    onStdoutLine?: (line: string) => void;
    onStderrLine?: (line: string) => void;
  },
  signal?: AbortSignal
) {
  return new Promise<{ exitCode: number; stdout: string; stderr: string }>((resolve, reject) => {
    const onAbort = () => {
      childProcess.kill("SIGTERM");
      reject(new DOMException("Scan aborted", "AbortError"));
    };

    if (signal?.aborted) {
      reject(new DOMException("Scan aborted", "AbortError"));
      return;
    }

    signal?.addEventListener("abort", onAbort, { once: true });
    const isWindowsBatchCommand = process.platform === "win32" && /\.(bat|cmd)$/i.test(command);

    const childProcess = isWindowsBatchCommand
      ? spawn([
          command,
          ...args.map((a) => `"${a.replaceAll('"', '\\"')}"`),
        ].join(" "), {
          cwd,
          shell: true,
          windowsHide: true,
        })
      : spawn(command, args, {
          cwd,
          shell: false,
          windowsHide: true,
        });

    let stdout = "";
    let stderr = "";
    const pushStdoutLine = createLineStreamHandler(hooks?.onStdoutLine);
    const pushStderrLine = createLineStreamHandler(hooks?.onStderrLine);

    childProcess.stdout?.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      pushStdoutLine(text);
    });

    childProcess.stderr?.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      pushStderrLine(text);
    });

    childProcess.on("error", (error) => {
      resolve({
        exitCode: -1,
        stdout,
        stderr: error instanceof Error ? error.message : String(error),
      });
    });
    childProcess.on("close", (exitCode) => {
      signal?.removeEventListener("abort", onAbort);
      resolve({
        exitCode: exitCode ?? -1,
        stdout,
        stderr,
      });
    });
  });
}

function toWslPath(targetPath: string) {
  const normalizedPath = path.resolve(targetPath).replace(/\\/g, "/");

  if (normalizedPath.startsWith("/")) {
    return normalizedPath;
  }

  const driveMatch = normalizedPath.match(/^([A-Za-z]):\/(.*)$/);

  if (!driveMatch) {
    return normalizedPath;
  }

  return `/mnt/${driveMatch[1].toLowerCase()}/${driveMatch[2]}`;
}

function runSemgrepInWsl(
  targetPath: string,
  hooks?: {
    onStderrLine?: (line: string) => void;
  },
  signal?: AbortSignal
) {
  const wslTargetPath = toWslPath(targetPath);

  return runCommand(
    "wsl.exe",
    [
      "bash",
      "-lc",
      `cd ${JSON.stringify(wslTargetPath)} && semgrep scan --config auto --json ${JSON.stringify(wslTargetPath)}`,
    ],
    workspaceRoot,
    {
      onStderrLine: hooks?.onStderrLine,
    },
    signal
  );
}

function normalizeSeverity(severity: string | undefined, source: ScanSource): ScanSeverity {
  const normalizedSeverity = severity?.toLowerCase();

  if (source === "dependency-check") {
    if (normalizedSeverity === "critical") {
      return "critical";
    }

    if (normalizedSeverity === "high") {
      return "high";
    }

    if (normalizedSeverity === "medium") {
      return "medium";
    }

    return "low";
  }

  if (normalizedSeverity === "error") {
    return "high";
  }

  if (normalizedSeverity === "warning") {
    return "medium";
  }

  if (normalizedSeverity === "info") {
    return "info";
  }

  return "medium";
}

function createEmptySeveritySummary() {
  return {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  } satisfies Record<ScanSeverity, number>;
}

function createIssueSummary(issues: ScanIssue[]) {
  const bySeverity = createEmptySeveritySummary();
  const bySource: Record<ScanSource, number> = {
    semgrep: 0,
    "dependency-check": 0,
  };

  for (const issue of issues) {
    bySeverity[issue.severity] += 1;
    bySource[issue.source] += 1;
  }

  return { bySeverity, bySource };
}

function parseSemgrepIssues(stdout: string): ScanIssue[] {
  if (!stdout.trim()) {
    return [];
  }

  const payload = JSON.parse(stdout) as {
    results?: Array<{
      check_id?: string;
      path?: string;
      start?: { line?: number };
      end?: { line?: number };
      extra?: {
        severity?: string;
        message?: string;
        metadata?: { cwe?: string[] | string; references?: string[] };
      };
    }>;
  };

  return (payload.results ?? []).map((result, index) => {
    const cweValues = result.extra?.metadata?.cwe;
    const referenceValues = result.extra?.metadata?.references;

    return {
      id: `${result.check_id ?? "semgrep"}:${result.path ?? "unknown"}:${result.start?.line ?? index}`,
      source: "semgrep",
      severity: normalizeSeverity(result.extra?.severity, "semgrep"),
      title: result.extra?.message ?? result.check_id ?? "Semgrep finding",
      description: result.extra?.message ?? result.check_id ?? "Semgrep finding",
      filePath: result.path ?? null,
      line: result.start?.line ?? null,
      endLine: result.end?.line ?? null,
      cwe: Array.isArray(cweValues) ? cweValues : cweValues ? [cweValues] : [],
      references: referenceValues ?? [],
    } satisfies ScanIssue;
  });
}

async function parseDependencyCheckIssues(reportPath: string): Promise<ScanIssue[]> {
  const reportContents = await fs.readFile(reportPath, "utf8");

  const payload = JSON.parse(reportContents) as {
    dependencies?: Array<{
      fileName?: string;
      filePath?: string;
      vulnerabilities?: Array<{
        name?: string;
        severity?: string;
        description?: string;
        cwes?: Array<{ cweId?: number | string } | string> | string[];
        references?: string[];
      }>;
    }>;
  };

  return (payload.dependencies ?? []).flatMap((dependency) => {
    const vulnerabilityList = dependency.vulnerabilities ?? [];

    return vulnerabilityList.map((vulnerability, index) => {
      const cweValues = vulnerability.cwes ?? [];

      return {
        id: `${vulnerability.name ?? "dependency-check"}:${dependency.fileName ?? "dependency"}:${index}`,
        source: "dependency-check",
        severity: normalizeSeverity(vulnerability.severity, "dependency-check"),
        title: vulnerability.name ?? "Dependency vulnerability",
        description:
          [dependency.fileName ? `Dependency: ${dependency.fileName}` : null, vulnerability.description ?? null]
            .filter(Boolean)
            .join("\n\n") || "Dependency vulnerability",
        filePath: dependency.filePath ?? dependency.fileName ?? null,
        line: null,
        endLine: null,
        cwe: Array.isArray(cweValues)
          ? cweValues.map((entry) => (typeof entry === "string" ? entry : `CWE-${entry.cweId ?? "unknown"}`))
          : [],
        references: vulnerability.references ?? [],
      } satisfies ScanIssue;
    });
  });
}

async function findDependencyCheckReportPath(reportDirectory: string): Promise<string | null> {
  const expectedReportPath = path.join(reportDirectory, "dependency-check-report.json");

  try {
    await fs.access(expectedReportPath);
    return expectedReportPath;
  } catch {
    // Fall through to a recursive search below.
  }

  const entries = await fs.readdir(reportDirectory, { withFileTypes: true });

  for (const entry of entries) {
    const entryPath = path.join(reportDirectory, entry.name);

    if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
      return entryPath;
    }

    if (entry.isDirectory()) {
      const nestedReportPath: string | null = await findDependencyCheckReportPath(entryPath);

      if (nestedReportPath) {
        return nestedReportPath;
      }
    }
  }

  return null;
}

async function waitForDependencyCheckReportPath(
  reportDirectory: string,
  timeoutMs = 120_000,
  pollIntervalMs = 500
): Promise<string | null> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    const reportPath = await findDependencyCheckReportPath(reportDirectory);

    if (reportPath) {
      return reportPath;
    }

    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }

  return null;
}

export async function runWorkspaceScan(
  request: WorkspaceScanRequest,
  hooks?: ScanExecutionHooks,
  taskPersistOptions?: { taskId?: string; projectPath?: string }
) {
  const targetPath = resolveWorkspaceTargetPath(request.path);
  const signal = hooks?.signal;
  const runCodeChecks = request.codeChecks ?? true;
  const runDependencyChecks = request.dependencyChecks ?? true;

  const semgrepResult: ScanToolResult = {
    command: process.env.SEMGREP_CLI?.trim() || "semgrep",
    exitCode: 0,
    issues: [],
    stderr: "",
  };

  const dependencyCheckResult: ScanToolResult = {
    command:
      process.env.DEPENDENCY_CHECK_CLI?.trim() ||
      (process.platform === "win32" ? "dependency-check.bat" : "dependency-check"),
    exitCode: 0,
    issues: [],
    stderr: "",
  };

  if (runCodeChecks) {
    emitLog(hooks, "section", "Running Code Pattern Scan...");

    const semgrepRun = await runSemgrepInWsl(targetPath, {
      onStderrLine: hooks?.onLog ? (line) => emitLog(hooks, classifyLogLine(line), line) : undefined,
    }, signal);

    semgrepResult.exitCode = semgrepRun.exitCode;

    if (semgrepRun.stdout.trim()) {
      semgrepResult.issues = parseSemgrepIssues(semgrepRun.stdout);
    }

    if (semgrepRun.stderr.trim()) {
      semgrepResult.stderr = semgrepRun.stderr;
    }

    emitLog(hooks, "section", `Code Pattern Scan complete with ${semgrepResult.issues.length} findings.`);
  }

  if (runDependencyChecks) {
    emitLog(hooks, "section", "Running OWASP Dependency-Check...");

    const tempReportDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "dependency-check-"));

    try {
      const dependencyArgs = ["--project", path.basename(targetPath), "--scan", targetPath, "--format", "JSON", "--out", tempReportDirectory, "--noupdate", "--disableRetireJs"];

      const dependencyRun = await runCommand(dependencyCheckResult.command, dependencyArgs, workspaceRoot, {
        onStdoutLine: hooks?.onLog ? (line) => emitLog(hooks, classifyLogLine(line), line) : undefined,
        onStderrLine: hooks?.onLog ? (line) => emitLog(hooks, classifyLogLine(line), line) : undefined,
      }, signal);

      // Add executed command representation for diagnostics
      dependencyCheckResult.stderr = `Executed: ${dependencyCheckResult.command} ${dependencyArgs
        .map((a) => (a.includes(" ") ? `"${a}"` : a))
        .join(" ")}`;

      dependencyCheckResult.exitCode = dependencyRun.exitCode;

      // Include stdout in the captured output to aid diagnostics.
      dependencyCheckResult.stderr = [dependencyRun.stderr, dependencyRun.stdout].filter(Boolean).join("\n\n--STDOUT--\n\n");

      // List files written to the temp report directory and include in stderr for debugging.
      try {
        const entries = await fs.readdir(tempReportDirectory, { withFileTypes: true });
        const listing = entries
          .map((e) => `${e.isDirectory() ? "[DIR]" : "[FILE]"} ${e.name}`)
          .join("\n");

        if (listing) {
          dependencyCheckResult.stderr += `\n\n--REPORT DIR LISTING--\n${listing}`;
        }
      } catch (dirErr) {
        dependencyCheckResult.stderr += `\n\n--REPORT DIR LISTING ERROR--\n${dirErr instanceof Error ? dirErr.message : String(dirErr)}`;
      }

      const reportPath = await waitForDependencyCheckReportPath(tempReportDirectory, 120_000, 500);

      dependencyCheckResult.issues = reportPath ? await parseDependencyCheckIssues(reportPath) : [];

      if (!reportPath) {
        dependencyCheckResult.stderr = dependencyCheckResult.stderr
          ? `${dependencyCheckResult.stderr}\nDependency-Check report file was not generated.`
          : "Dependency-Check report file was not generated.";
      }

      emitLog(hooks, "section", `Dependency-Check complete with ${dependencyCheckResult.issues.length} findings.`);
    } finally {
      await fs.rm(tempReportDirectory, { recursive: true, force: true });
    }
  }

  const allIssues = [...semgrepResult.issues, ...dependencyCheckResult.issues];
  const { bySeverity, bySource } = createIssueSummary(allIssues);

  return {
    targetPath,
    semgrep: semgrepResult,
    dependencyCheck: dependencyCheckResult,
    summary: {
      totalIssues: allIssues.length,
      bySeverity,
      bySource,
    },
  } satisfies WorkspaceScanResult;
}

export async function runAndPersistWorkspaceScan(
  request: WorkspaceScanRequest,
  hooks?: ScanExecutionHooks,
  taskPersistOptions?: { taskId?: string; projectPath?: string }
) {
  const result = await runWorkspaceScan(request, hooks, taskPersistOptions);

  const projectPath = taskPersistOptions?.projectPath ?? result.targetPath;

  try {
    await persistScanResult(result, projectPath);
  } catch {
    // Persistence failure should not block the scan result.
  }

  return result;
}