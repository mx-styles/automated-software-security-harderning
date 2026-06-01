import fs from "node:fs/promises";
import path from "node:path";
import { generatePatchJSONFromAI, loadAIConfig, type PatchAIPrompt } from "@/lib/ai";
import type { WorkspaceScanResult, ScanIssue, ScanSeverity } from "@/lib/scan";

export type FindingCategory =
  | "Unsafe Input Functions"
  | "Hardcoded Secrets"
  | "Weak Cryptography"
  | "SQL Injection Patterns"
  | "Path Traversal"
  | "Insecure Deserialization"
  | "Unsafe File Operations"
  | "Deprecated APIs"
  | "General Hardening";

export type PatchOperation = "replace" | "insert" | "delete" | "create" | "rename";

export type PatchStatus = "Generated" | "Approved" | "Rejected" | "Applied" | "Failed";

export interface Finding {
  id: string;
  title: string;
  severity: ScanSeverity;
  category: FindingCategory;
  file: string | null;
  line: number | null;
  message: string;
  codeSnippet: string;
  source: "semgrep" | "dependency-check";
  references: string[];
}

export interface FindingGroup {
  groupId: string;
  category: FindingCategory;
  findings: Finding[];
}

export interface ContextExtraction {
  findingId: string;
  file: string;
  startLine: number;
  endLine: number;
  imports: string[];
  declaration: string | null;
  relatedCalls: string[];
  nearbyCode: string;
}

export interface PatchRequest {
  requestId: string;
  category: FindingCategory;
  findings: Finding[];
  context: ContextExtraction[];
}

export interface GeneratedPatchOperation {
  file: string;
  operation: PatchOperation;
  replacement?: string;
  oldString?: string;
  newString?: string;
  newPath?: string;
  reason: string;
}

export interface JSONPatchOperation {
  op: "add" | "remove" | "replace" | "move" | "copy" | "test";
  path: string;
  value?: unknown;
  from?: string;
}

export interface FileJSONPatches {
  file: string;
  patches: JSONPatchOperation[];
}

export interface GeneratedPatch {
  id: string;
  requestId: string;
  title: string;
  category: FindingCategory;
  severity: "high" | "medium";
  status: PatchStatus;
  confidence: number;
  riskReductionEstimate: number;
  affectedFiles: string[];
  explanation: string;
  operations: GeneratedPatchOperation[];
  jsonPatches: FileJSONPatches[];
  lineHint?: number;
}

export interface PatchQueue {
  queueId: string;
  targetPath: string;
  generatedAt: string;
  groups: FindingGroup[];
  patchRequests: PatchRequest[];
  patches: GeneratedPatch[];
  validationErrors: string[];
  logs: string[];
}

export interface PatchApplyResult {
  queueId: string;
  appliedPatchIds: string[];
  failedPatchIds: string[];
  filesModified: string[];
  rollbackPerformed: boolean;
  backupDirectory: string | null;
  error?: string;
}

const ALLOWED_OPERATIONS = new Set<PatchOperation>(["replace", "insert", "delete", "create", "rename"]);

function nowIso() {
  return new Date().toISOString();
}

function toId(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

function toWindowsPathFromWsl(candidatePath: string) {
  const normalized = candidatePath.replace(/\\/g, "/");
  const match = normalized.match(/^\/mnt\/([a-z])\/(.+)$/i);

  if (!match) {
    return candidatePath;
  }

  return `${match[1].toUpperCase()}:/${match[2]}`;
}

function classifyCategory(issue: ScanIssue): FindingCategory {
  const text = `${issue.title} ${issue.description} ${issue.cwe.join(" ")}`.toLowerCase();

  if (/sql\s*inject|sqli|query\s*concat|cwe-89/.test(text)) {
    return "SQL Injection Patterns";
  }

  if (/hardcoded|secret|api[_-]?key|token|password|credential|cwe-798/.test(text)) {
    return "Hardcoded Secrets";
  }

  if (/crypto|md5|sha1|des\b|rc4|tls\s*1\.[01]|cwe-327/.test(text)) {
    return "Weak Cryptography";
  }

  if (/path\s*traversal|directory\s*traversal|\.\.\/|cwe-22/.test(text)) {
    return "Path Traversal";
  }

  if (/deserializ|pickle|yaml\.load|objectinputstream|cwe-502/.test(text)) {
    return "Insecure Deserialization";
  }

  if (/unsafe\s*input|gets\(|strcpy\(|scanf\(|unbounded\s*copy|cwe-120|cwe-242/.test(text)) {
    return "Unsafe Input Functions";
  }

  if (/unsafe\s*file|temp\s*file|race\s*condition|cwe-377/.test(text)) {
    return "Unsafe File Operations";
  }

  if (/deprecated|legacy|obsolete|cwe-477/.test(text)) {
    return "Deprecated APIs";
  }

  return "General Hardening";
}

function severityToPriority(severity: ScanSeverity): "high" | "medium" {
  if (severity === "critical" || severity === "high") {
    return "high";
  }

  return "medium";
}

function findBestReferenceLine(contentLines: string[], hintLine: number | null) {
  if (hintLine && hintLine > 0 && hintLine <= contentLines.length) {
    return hintLine;
  }

  return Math.min(contentLines.length, 1);
}

function extractImports(lines: string[]) {
  return lines
    .filter((line) => /^\s*(import\s|from\s+|const\s+\w+\s*=\s*require\(|#include\s+)/.test(line))
    .slice(0, 30);
}

function extractDeclaration(lines: string[], lineIndex: number) {
  for (let index = Math.max(0, lineIndex - 1); index >= 0; index -= 1) {
    const candidate = lines[index].trim();

    if (/^(export\s+)?(async\s+)?function\s+\w+/.test(candidate)) {
      return candidate;
    }

    if (/^(export\s+)?class\s+\w+/.test(candidate)) {
      return candidate;
    }

    if (/^\w+[\w\s*]+\([^)]*\)\s*\{?$/.test(candidate) && !candidate.startsWith("if") && !candidate.startsWith("for") && !candidate.startsWith("while")) {
      return candidate;
    }
  }

  return null;
}

function extractRelatedCalls(snippet: string) {
  const seen = new Set<string>();
  const callRegex = /\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
  const ignored = new Set(["if", "for", "while", "switch", "return", "catch", "function"]);

  let match: RegExpExecArray | null;

  while ((match = callRegex.exec(snippet)) !== null) {
    const symbol = match[1];

    if (!ignored.has(symbol)) {
      seen.add(symbol);
    }
  }

  return [...seen].slice(0, 20);
}

async function safeReadFileLines(absolutePath: string) {
  const content = await fs.readFile(absolutePath, "utf8");
  const lines = content.split(/\r?\n/);
  return { content, lines };
}

async function extractContext(targetPath: string, finding: Finding): Promise<ContextExtraction | null> {
  if (!finding.file) {
    return null;
  }

  const workspaceResolved = path.resolve(targetPath);
  const normalizedFile = toWindowsPathFromWsl(finding.file);
  const candidatePaths = [
    path.isAbsolute(normalizedFile) ? path.resolve(normalizedFile) : "",
    path.resolve(workspaceResolved, normalizedFile),
    path.resolve(process.cwd(), normalizedFile),
  ].filter(Boolean);

  for (const absolutePath of candidatePaths) {
    try {
      const stat = await fs.stat(absolutePath);

      if (!stat.isFile()) {
        continue;
      }

      const { lines, content } = await safeReadFileLines(absolutePath);
      const referenceLine = findBestReferenceLine(lines, finding.line);
const startLine = Math.max(1, referenceLine - 20);
const endLine = Math.min(lines.length, referenceLine + 20);
      const nearbyLines = lines.slice(startLine - 1, endLine);
      const nearbyCode = nearbyLines.join("\n");
      const imports = extractImports(lines.slice(0, Math.min(lines.length, 120)));
      const declaration = extractDeclaration(lines, referenceLine - 1);

      return {
        findingId: finding.id,
        file: absolutePath,
        startLine,
        endLine,
        imports,
        declaration,
        relatedCalls: extractRelatedCalls(nearbyCode),
        nearbyCode,
      };
    } catch {
      // Try next candidate path.
    }
  }

  return null;
}

async function normalizeFindings(scanResult: WorkspaceScanResult): Promise<Finding[]> {
  const allIssues = [...scanResult.semgrep.issues];

  const results: Finding[] = [];

  for (const issue of allIssues) {
    // For code findings (semgrep), prefer the human-friendly title coming after the CWE colon
    // e.g. "CWE-353: Missing Support for Integrity Check" -> "Missing Support for Integrity Check"
    let title = issue.title;

    try {
      if (issue.source === "semgrep" && Array.isArray(issue.cwe) && issue.cwe.length > 0) {
        const firstCwe = String(issue.cwe[0]);
        const parts = firstCwe.split(":");

        if (parts.length > 1) {
          const rhs = parts.slice(1).join(":").trim();

          if (rhs.length > 0) {
            title = rhs;
          }
        }
      }
    } catch {
      // Fall back to the original issue.title on any unexpected shape.
    }

    let codeSnippet = issue.description;

    // If we have a file path and a reasonable line number, try to read the actual source lines
    if (issue.filePath && typeof issue.line === "number" && issue.line > 0) {
      try {
        const normalized = toWindowsPathFromWsl(issue.filePath);
        const candidatePaths = [
          path.isAbsolute(normalized) ? path.resolve(normalized) : "",
          path.resolve(scanResult.targetPath, normalized),
          path.resolve(process.cwd(), normalized),
        ].filter(Boolean);

        for (const absolutePath of candidatePaths) {
          try {
            const { lines } = await safeReadFileLines(absolutePath);
            if (issue.line && issue.line > 0 && issue.line <= lines.length) {
              const contextStart = Math.max(0, issue.line - 4);
              const contextEnd = Math.min(lines.length, issue.line + 3);
              const found = lines.slice(contextStart, contextEnd).map((l) => l.trim()).filter(Boolean).join("\n");
              if (found.length > 0) {
                codeSnippet = found;
                break;
              }
            }
          } catch {
            // try next candidate
          }
        }
      } catch {
        // ignore file read failures
      }
    }

    results.push({
      id: issue.id,
      title,
      severity: issue.severity,
      category: classifyCategory(issue),
      file: issue.filePath,
      line: issue.line,
      message: issue.description,
      codeSnippet,
      source: issue.source,
      references: issue.references,
    });
  }

  return results;
}

function deduplicateFindings(findings: Finding[]): Finding[] {
  const seen = new Set<string>();
  const deduped: Finding[] = [];

  for (const finding of findings) {
    const key = [
      finding.category,
      finding.file?.toLowerCase() ?? "no-file",
      finding.line ?? 0,
      finding.title.trim().toLowerCase(),
    ].join("|");

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(finding);
  }

  return deduped;
}

function groupFindings(findings: Finding[]): FindingGroup[] {
  const grouped = new Map<FindingCategory, Finding[]>();

  for (const finding of findings) {
    const existing = grouped.get(finding.category) ?? [];
    existing.push(finding);
    grouped.set(finding.category, existing);
  }

  return [...grouped.entries()].map(([category, groupedFindings], index) => ({
    groupId: `group-${index + 1}-${toId(category)}`,
    category,
    findings: groupedFindings,
  }));
}

async function buildPatchRequests(targetPath: string, groups: FindingGroup[]) {
  const requests: PatchRequest[] = [];

  for (const group of groups) {
    const contexts = await Promise.all(group.findings.map((finding) => extractContext(targetPath, finding)));

    requests.push({
      requestId: `req-${toId(group.category)}-${group.findings.length}`,
      category: group.category,
      findings: group.findings,
      context: contexts.filter((context): context is ContextExtraction => context !== null),
    });
  }

  return requests;
}

function extractJsonPayload(content: string) {
  const trimmed = content.trim();
  const startIndex = trimmed.indexOf("{");
  const endIndex = trimmed.lastIndexOf("}");

  if (startIndex === -1 || endIndex === -1 || endIndex <= startIndex) {
    throw new Error("AI response was not valid JSON");
  }

  return JSON.parse(trimmed.slice(startIndex, endIndex + 1)) as unknown;
}

function buildJSONPatches(context: ContextExtraction, operation: GeneratedPatchOperation): FileJSONPatches {
  const patches: JSONPatchOperation[] = [];
  const file = operation.file;

  if (operation.operation === "create" && operation.replacement) {
    // For file creation, represent as adding the entire file content
    const lines = operation.replacement.split(/\r?\n/);
    patches.push({
      op: "add",
      path: "/content",
      value: lines,
    });
  } else if (operation.oldString && operation.newString) {
    // For search-replace, represent as a replace operation on the file content
    patches.push({
      op: "replace",
      path: "/content",
      value: {
        old: operation.oldString,
        new: operation.newString,
      },
    });
  } else if (operation.operation === "rename" && operation.newPath) {
    // For rename, represent as a move operation
    patches.push({
      op: "move",
      path: "/path",
      from: "/path",
    });
    patches.push({
      op: "replace",
      path: "/path",
      value: operation.newPath,
    });
  }

  return {
    file,
    patches: patches.length > 0 ? patches : [{ op: "test", path: "/", value: {} }],
  };
}


function validatePatchOperations(patches: GeneratedPatch[]) {
  const errors: string[] = [];
  const validPatches: GeneratedPatch[] = [];
  const operationFingerprints = new Set<string>();

  for (const patch of patches) {
    let patchValid = true;

    for (const operation of patch.operations) {
      if (!ALLOWED_OPERATIONS.has(operation.operation)) {
        errors.push(`${patch.id}: unsupported operation ${operation.operation}`);
        patchValid = false;
        continue;
      }

      if (!operation.file || !operation.reason) {
        errors.push(`${patch.id}: missing required operation fields`);
        patchValid = false;
        continue;
      }

      if (operation.operation === "create") {
        if (!operation.replacement) {
          errors.push(`${patch.id}: create operation missing replacement content`);
          patchValid = false;
        }
      } else if (operation.operation === "rename") {
        if (!operation.newPath) {
          errors.push(`${patch.id}: rename operation missing newPath`);
          patchValid = false;
        }
      } else if (operation.oldString && operation.newString) {
        // Search-replace based operation is valid
      } else {
        errors.push(`${patch.id}: invalid operation (must provide oldString/newString pair for replace/insert/delete)`);
        patchValid = false;
      }

      const fingerprint = JSON.stringify({
        file: operation.file,
        op: operation.operation,
        oldString: operation.oldString,
        newString: operation.newString,
        replacement: operation.replacement,
        newPath: operation.newPath,
      });

      if (operationFingerprints.has(fingerprint)) {
        errors.push(`${patch.id}: duplicate patch operation`);
        patchValid = false;
      } else {
        operationFingerprints.add(fingerprint);
      }
    }

    if (patchValid) {
      validPatches.push(patch);
    }
  }

  return { validPatches, errors };
}

function createPatchTitle(finding: Finding, category: FindingCategory) {
  return `${category}: ${finding.title}`;
}

function createConfidence(finding: Finding) {
  if (finding.severity === "critical" || finding.severity === "high") {
    return 0.82;
  }

  if (finding.severity === "medium") {
    return 0.71;
  }

  return 0.63;
}

function createRiskReduction(finding: Finding) {
  if (finding.severity === "critical") {
    return 0.35;
  }

  if (finding.severity === "high") {
    return 0.26;
  }

  if (finding.severity === "medium") {
    return 0.16;
  }

  return 0.08;
}

function clampPercent(value: number | undefined, fallback: number) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return fallback;
  }

  return Math.max(0, Math.min(1, value));
}

function normalizeAiOperation(operation: Partial<GeneratedPatchOperation>, context: ContextExtraction, targetPath: string) {
  const normalizedFile = operation.file ? operation.file : context.file;
  const operationType = operation.operation;

  if (!normalizedFile || !operationType || !ALLOWED_OPERATIONS.has(operationType as PatchOperation)) {
    return null;
  }

  // Handle Search-Replace based operations (Claw-code style)
  if (operation.oldString && operation.newString) {
    return {
      file: path.resolve(normalizedFile),
      operation: operationType as PatchOperation,
      oldString: operation.oldString,
      newString: operation.newString,
      reason: operation.reason ?? "AI-generated hardening patch",
    } satisfies GeneratedPatchOperation;
  }

  if (operationType === "create") {
    if (!operation.replacement || String(operation.replacement).trim() === "") {
      return null;
    }

    return {
      file: path.resolve(normalizedFile),
      operation: operationType,
      replacement: operation.replacement,
      reason: operation.reason ?? "AI-generated hardening patch",
    } satisfies GeneratedPatchOperation;
  }

  if (operationType === "rename") {
    if (!operation.newPath) {
      return null;
    }

    return {
      file: path.resolve(normalizedFile),
      operation: operationType,
      newPath: path.resolve(targetPath, operation.newPath),
      reason: operation.reason ?? "AI-generated hardening patch",
    } satisfies GeneratedPatchOperation;
  }

  return null;
}

async function generatePatches(
  targetPath: string,
  patchRequests: PatchRequest[],
  hooks?: {
    onPatch?: (patch: GeneratedPatch) => void;
    onLog?: (message: string) => void;
  },
  taskPersistOptions?: { taskId?: string; projectPath?: string }
) {
  const logs: string[] = [];
  const aiConfig = loadAIConfig();

  const log = (message: string) => {
    logs.push(message);
    hooks?.onLog?.(message);
  };

  const tasks: Array<{ request: PatchRequest; finding: Finding; context: ContextExtraction; taskIndex: number }> = [];
  let taskIndex = 0;

  for (const request of patchRequests) {
    log(`Generating structured patches for ${request.category} (${request.findings.length} findings).`);

    for (const finding of request.findings) {
      if (!finding.file) {
        log(`Skipped finding ${finding.id}: missing file path.`);
        continue;
      }

      const context = request.context.find((ctx) => ctx.findingId === finding.id);

      if (!context) {
        log(`Skipped finding ${finding.id}: no extracted context available.`);
        continue;
      }

      if (!aiConfig) {
        log(`AI not configured; skipping AI generation for ${finding.id}.`);
        continue;
      }

      tasks.push({ request, finding, context, taskIndex });
      taskIndex++;
    }
  }

  const results = await Promise.allSettled(
    tasks.map(async ({ request, finding, context, taskIndex: index }) => {
      try {
        const aiInput: PatchAIPrompt = {
          title: finding.title,
          category: finding.category,
          findingId: finding.id,
          findingTitle: finding.title,
          severity: finding.severity,
          file: context.file,
          line: finding.line,
          message: finding.message,
          imports: context.imports,
          declaration: context.declaration,
          relatedCalls: context.relatedCalls,
          nearbyCode: context.nearbyCode,
        };

        if (!aiConfig) {
          return null;
        }

        const aiContent = await generatePatchJSONFromAI(aiConfig, aiInput);
        const parsed = extractJsonPayload(aiContent) as {
          title?: string;
          explanation?: string;
          confidence?: number;
          riskReductionEstimate?: number;
          affectedFiles?: string[];
          operations?: Array<Partial<GeneratedPatchOperation>>;
        };

        const operations = (parsed.operations ?? []).reduce<GeneratedPatchOperation[]>((accumulator, operation) => {
          const normalizedOperation = normalizeAiOperation(operation, context, targetPath);

          if (normalizedOperation) {
            accumulator.push(normalizedOperation);
          }

          return accumulator;
        }, []);

        if (operations.length === 0) {
          log(`AI produced no valid operations for ${finding.id}; skipping patch.`);
          return null;
        }

        const jsonPatches = operations.map((operation) => buildJSONPatches(context, operation));

        const patch: GeneratedPatch = {
          id: `patch-${String(index + 1).padStart(3, "0")}`,
          requestId: request.requestId,
          title: parsed.title?.trim() || createPatchTitle(finding, request.category),
          category: request.category,
          severity: severityToPriority(finding.severity),
          status: "Generated",
          confidence: clampPercent(parsed.confidence, createConfidence(finding)),
          riskReductionEstimate: clampPercent(parsed.riskReductionEstimate, createRiskReduction(finding)),
          affectedFiles: parsed.affectedFiles?.filter(Boolean).length ? parsed.affectedFiles.filter(Boolean) : operations.map((operation) => operation.file),
          explanation: parsed.explanation?.trim() ?? "AI-generated patch",
          operations,
          jsonPatches,
          lineHint: finding.line ?? 1,
        };

        hooks?.onPatch?.(patch);
        return patch;
      } catch (error) {
        log(
          `AI generation failed for ${finding.id}: ${error instanceof Error ? error.message : "unknown error"}. Patch skipped.`
        );
        return null;
      }
    })
  );

  const generated: GeneratedPatch[] = [];
  for (const result of results) {
    if (result.status === "fulfilled" && result.value) {
      generated.push(result.value);
    }
  }

  for (let index = 0; index < generated.length; index++) {
    generated[index].id = `patch-${String(index + 1).padStart(3, "0")}`;
  }

  return { generated, logs };
}

export async function buildPatchQueueFromScan(
  scanResult: WorkspaceScanResult,
  hooks?: {
    onPatch?: (patch: GeneratedPatch) => void;
    onLog?: (message: string) => void;
  },
  taskPersistOptions?: { taskId?: string; projectPath?: string }
) {
  const normalizedFindings = await normalizeFindings(scanResult);
  const dedupedFindings = deduplicateFindings(normalizedFindings);
  const groupedFindings = groupFindings(dedupedFindings);
  const patchRequests = await buildPatchRequests(scanResult.targetPath, groupedFindings);
  const generationResult = await generatePatches(scanResult.targetPath, patchRequests, hooks, taskPersistOptions);
  const validationResult = validatePatchOperations(generationResult.generated);

  const queue: PatchQueue = {
    queueId: `queue-${Date.now()}`,
    targetPath: scanResult.targetPath,
    generatedAt: nowIso(),
    groups: groupedFindings,
    patchRequests,
    patches: validationResult.validPatches,
    validationErrors: validationResult.errors,
    logs: generationResult.logs,
  };

  return queue;
}

async function ensureDirectory(targetDirectory: string) {
  await fs.mkdir(targetDirectory, { recursive: true });
}

export async function savePatchQueue(queue: PatchQueue, projectPath?: string) {
  const rootPath = projectPath ? path.resolve(projectPath) : process.cwd();
  const queueDirectory = path.join(rootPath, ".hardening", "patch-queue");

  await ensureDirectory(queueDirectory);

  const queuePath = path.join(queueDirectory, `${queue.queueId}.json`);
  const latestPath = path.join(queueDirectory, "latest.json");

  const serialized = JSON.stringify(queue, null, 2);

  await fs.writeFile(queuePath, serialized, "utf8");
  await fs.writeFile(latestPath, serialized, "utf8");

  return { queuePath, latestPath };
}

export async function loadLatestPatchQueue(projectPath?: string) {
  const rootPath = projectPath ? path.resolve(projectPath) : process.cwd();
  const latestPath = path.join(rootPath, ".hardening", "patch-queue", "latest.json");

  const payload = await fs.readFile(latestPath, "utf8");

  return JSON.parse(payload) as PatchQueue;
}

async function applyPatchOperations(operations: GeneratedPatchOperation[]) {
  const operationsByFile = new Map<string, GeneratedPatchOperation[]>();

  for (const operation of operations) {
    const list = operationsByFile.get(operation.file) ?? [];
    list.push(operation);
    operationsByFile.set(operation.file, list);
  }

  const modifiedFiles = new Set<string>();

  for (const [filePath, fileOperations] of operationsByFile.entries()) {
    const absolutePath = path.resolve(filePath);

    if (fileOperations.some((operation) => operation.operation === "create")) {
      const createOperation = fileOperations.find((operation) => operation.operation === "create");

      if (createOperation) {
        await fs.mkdir(path.dirname(absolutePath), { recursive: true });
        await fs.writeFile(absolutePath, createOperation.replacement ?? "", "utf8");
        modifiedFiles.add(absolutePath);
      }
    }

    if (fileOperations.some((operation) => operation.operation === "rename")) {
      const renameOperation = fileOperations.find((operation) => operation.operation === "rename");

      if (renameOperation?.newPath) {
        await fs.rename(absolutePath, path.resolve(renameOperation.newPath));
        modifiedFiles.add(absolutePath);
      }
    }

    // Handle Search-Replace operations (Claw-code style)
    const searchReplaceOps = fileOperations.filter(op => op.oldString && op.newString);
    if (searchReplaceOps.length > 0) {
      let content = await fs.readFile(absolutePath, "utf8");
      for (const op of searchReplaceOps) {
        if (op.oldString && op.newString) {
          if (content.includes(op.oldString)) {
            content = content.replace(op.oldString, op.newString);
          } else {
            console.warn(`Search string not found in ${filePath}: ${op.oldString.slice(0, 50)}...`);
          }
        }
      }
      await fs.writeFile(absolutePath, content, "utf8");
      modifiedFiles.add(absolutePath);
    }
  }

  return [...modifiedFiles];
}

async function createBackup(projectPath: string, files: string[]) {
  const backupDirectory = path.join(projectPath, "backup", `${Date.now()}`);

  await ensureDirectory(backupDirectory);

  for (const filePath of files) {
    const absolutePath = path.resolve(filePath);

    try {
      const fileStat = await fs.stat(absolutePath);

      if (!fileStat.isFile()) {
        continue;
      }

      const relativePath = path.relative(projectPath, absolutePath);
      const backupPath = path.join(backupDirectory, relativePath);

      await ensureDirectory(path.dirname(backupPath));
      await fs.copyFile(absolutePath, backupPath);
    } catch {
      // Skip missing files for backup.
    }
  }

  return backupDirectory;
}

async function restoreBackup(projectPath: string, backupDirectory: string) {
  const stack = [backupDirectory];

  while (stack.length > 0) {
    const current = stack.pop();

    if (!current) {
      continue;
    }

    const entries = await fs.readdir(current, { withFileTypes: true });

    for (const entry of entries) {
      const sourcePath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        stack.push(sourcePath);
        continue;
      }

      const relativePath = path.relative(backupDirectory, sourcePath);
      const restorePath = path.join(projectPath, relativePath);
      await ensureDirectory(path.dirname(restorePath));
      await fs.copyFile(sourcePath, restorePath);
    }
  }
}

export async function applyApprovedPatches(
  projectPath: string,
  queue: PatchQueue,
  approvedPatchIds: string[]
): Promise<PatchApplyResult> {
  const approvedPatchSet = new Set(approvedPatchIds);
  const approvedPatches = queue.patches.filter((patch) => approvedPatchSet.has(patch.id));

  if (approvedPatches.length === 0) {
    return {
      queueId: queue.queueId,
      appliedPatchIds: [],
      failedPatchIds: [],
      filesModified: [],
      rollbackPerformed: false,
      backupDirectory: null,
    };
  }

  const allTargetFiles = approvedPatches.flatMap((patch) => patch.operations.map((operation) => operation.file));
  const uniqueFiles = [...new Set(allTargetFiles.map((entry) => path.resolve(entry)))];
  let backupDirectory: string | null = null;

  try {
    backupDirectory = await createBackup(projectPath, uniqueFiles);
    const filesModified = await applyPatchOperations(approvedPatches.flatMap((patch) => patch.operations));

    const updatedQueue: PatchQueue = {
      ...queue,
      patches: queue.patches.map((patch) => {
        if (!approvedPatchSet.has(patch.id)) {
          return patch;
        }

        return { ...patch, status: "Applied" };
      }),
    };

    await savePatchQueue(updatedQueue, projectPath);

    return {
      queueId: queue.queueId,
      appliedPatchIds: approvedPatches.map((patch) => patch.id),
      failedPatchIds: [],
      filesModified,
      rollbackPerformed: false,
      backupDirectory,
    };
  } catch (error) {
    if (backupDirectory) {
      await restoreBackup(projectPath, backupDirectory);
    }

    const failedIds = approvedPatches.map((patch) => patch.id);
    const updatedQueue: PatchQueue = {
      ...queue,
      patches: queue.patches.map((patch) =>
        approvedPatchSet.has(patch.id) ? { ...patch, status: "Failed" } : patch
      ),
    };

    await savePatchQueue(updatedQueue, projectPath);

    return {
      queueId: queue.queueId,
      appliedPatchIds: [],
      failedPatchIds: failedIds,
      filesModified: [],
      rollbackPerformed: Boolean(backupDirectory),
      backupDirectory,
      error: error instanceof Error ? error.message : "Unable to apply patches",
    };
  }
}
