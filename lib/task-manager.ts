import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export type TaskType = "scan" | "patch-generate" | "patch-apply";
export type TaskStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

export interface TaskEvent {
  type: string;
  timestamp: string;
  data?: unknown;
}

export interface TaskRecord {
  taskId: string;
  taskType: TaskType;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  error: string | null;
  projectPath: string | null;
  scanResultPath: string | null;
  patchQueueId: string | null;
  events: TaskEvent[];
  metadata: Record<string, unknown>;
}

const TASKS_DIR = ".hardening/tasks";
const REGISTRY_FILE = ".hardening/tasks/registry.json";

const activeControllers = new Map<string, AbortController>();

function getTasksDir(projectPath?: string) {
  const root = projectPath ? path.resolve(projectPath) : process.cwd();
  return path.join(root, TASKS_DIR);
}

function getRegistryPath(projectPath?: string) {
  const root = projectPath ? path.resolve(projectPath) : process.cwd();
  return path.join(root, REGISTRY_FILE);
}

function getTaskFilePath(taskId: string, projectPath?: string) {
  return path.join(getTasksDir(projectPath), `${taskId}.json`);
}

async function ensureTasksDir(projectPath?: string) {
  await fs.mkdir(getTasksDir(projectPath), { recursive: true });
}

export function getAbortController(taskId: string): AbortController | undefined {
  return activeControllers.get(taskId);
}

export function setAbortController(taskId: string, controller: AbortController) {
  activeControllers.set(taskId, controller);
}

export function deleteAbortController(taskId: string) {
  activeControllers.delete(taskId);
}

export async function createTask(
  taskType: TaskType,
  metadata: Record<string, unknown> = {},
  projectPath?: string
): Promise<TaskRecord> {
  await ensureTasksDir(projectPath);

  const taskId = `${taskType}-${randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  const task: TaskRecord = {
    taskId,
    taskType,
    status: "pending",
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    error: null,
    projectPath: projectPath ?? null,
    scanResultPath: null,
    patchQueueId: null,
    events: [{ type: "created", timestamp: now, data: metadata }],
    metadata,
  };

  await fs.writeFile(getTaskFilePath(taskId, projectPath), JSON.stringify(task, null, 2), "utf8");
  await appendToRegistry(taskId, taskType, projectPath);

  return task;
}

export async function updateTask(
  taskId: string,
  updates: Partial<Pick<TaskRecord, "status" | "error" | "completedAt" | "scanResultPath" | "patchQueueId" | "projectPath">>,
  projectPath?: string
): Promise<TaskRecord> {
  const task = await loadTask(taskId, projectPath);

  if (!task) {
    throw new Error(`Task not found: ${taskId}`);
  }

  const updatedTask: TaskRecord = {
    ...task,
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  await fs.writeFile(getTaskFilePath(taskId, projectPath), JSON.stringify(updatedTask, null, 2), "utf8");

  return updatedTask;
}

export async function addTaskEvent(
  taskId: string,
  event: Omit<TaskEvent, "timestamp">,
  projectPath?: string
): Promise<TaskRecord | null> {
  const task = await loadTask(taskId, projectPath);

  if (!task) {
    return null;
  }

  const enrichedEvent: TaskEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };

  task.events.push(enrichedEvent);
  task.updatedAt = new Date().toISOString();

  await fs.writeFile(getTaskFilePath(taskId, projectPath), JSON.stringify(task, null, 2), "utf8");

  return task;
}

export async function loadTask(taskId: string, projectPath?: string): Promise<TaskRecord | null> {
  try {
    const filePath = getTaskFilePath(taskId, projectPath);
    const contents = await fs.readFile(filePath, "utf8");
    return JSON.parse(contents) as TaskRecord;
  } catch {
    return null;
  }
}

export async function loadTaskByType(taskType: TaskType, projectPath?: string): Promise<TaskRecord | null> {
  const registry = await loadRegistry(projectPath);

  if (!registry) {
    return null;
  }

  const entries = registry.filter((entry) => entry.taskType === taskType);

  if (entries.length === 0) {
    return null;
  }

  const latestEntry = entries[entries.length - 1];
  return loadTask(latestEntry.taskId, projectPath);
}

export async function loadLatestRunningTask(taskType: TaskType, projectPath?: string): Promise<TaskRecord | null> {
  const registry = await loadRegistry(projectPath);

  if (!registry) {
    return null;
  }

  const entries = registry.filter((entry) => entry.taskType === taskType);

  for (let i = entries.length - 1; i >= 0; i--) {
    const task = await loadTask(entries[i].taskId, projectPath);

    if (task && (task.status === "running" || task.status === "pending")) {
      return task;
    }
  }

  return null;
}

export async function startTask(taskId: string, projectPath?: string): Promise<TaskRecord> {
  const controller = new AbortController();
  activeControllers.set(taskId, controller);

  const task = await updateTask(taskId, { status: "running" }, projectPath);
  await addTaskEvent(taskId, { type: "started" }, projectPath);

  return task;
}

export async function completeTask(taskId: string, projectPath?: string): Promise<TaskRecord> {
  deleteAbortController(taskId);

  const task = await updateTask(taskId, {
    status: "completed",
    completedAt: new Date().toISOString(),
  }, projectPath);

  await addTaskEvent(taskId, { type: "completed" }, projectPath);

  return task;
}

export async function failTask(taskId: string, error: string, projectPath?: string): Promise<TaskRecord> {
  deleteAbortController(taskId);

  const task = await updateTask(taskId, {
    status: "failed",
    error,
    completedAt: new Date().toISOString(),
  }, projectPath);

  await addTaskEvent(taskId, { type: "failed", data: { error } }, projectPath);

  return task;
}

export async function cancelTask(taskId: string, projectPath?: string): Promise<TaskRecord> {
  const controller = activeControllers.get(taskId);

  if (controller) {
    controller.abort();
    deleteAbortController(taskId);
  }

  const task = await updateTask(taskId, {
    status: "cancelled",
    completedAt: new Date().toISOString(),
  }, projectPath);

  await addTaskEvent(taskId, { type: "cancelled" }, projectPath);

  return task;
}

async function appendToRegistry(taskId: string, taskType: TaskType, projectPath?: string) {
  await ensureTasksDir(projectPath);

  const registryPath = getRegistryPath(projectPath);
  let registry: Array<{ taskId: string; taskType: TaskType; createdAt: string }> = [];

  try {
    const contents = await fs.readFile(registryPath, "utf8");
    registry = JSON.parse(contents);
  } catch {
    registry = [];
  }

  registry.push({ taskId, taskType, createdAt: new Date().toISOString() });

  await fs.writeFile(registryPath, JSON.stringify(registry, null, 2), "utf8");
}

export async function loadRegistry(projectPath?: string): Promise<Array<{ taskId: string; taskType: TaskType; createdAt: string }> | null> {
  try {
    const contents = await fs.readFile(getRegistryPath(projectPath), "utf8");
    return JSON.parse(contents);
  } catch {
    return null;
  }
}

export async function saveScanResult(taskId: string, scanResult: unknown, projectPath?: string): Promise<string> {
  await ensureTasksDir(projectPath);

  const dir = path.join(getTasksDir(projectPath), "results");
  await fs.mkdir(dir, { recursive: true });

  const resultPath = path.join(dir, `${taskId}-scan-result.json`);
  await fs.writeFile(resultPath, JSON.stringify(scanResult, null, 2), "utf8");

  await updateTask(taskId, { scanResultPath: resultPath }, projectPath);

  return resultPath;
}

export async function loadScanResult(taskId: string, projectPath?: string): Promise<unknown | null> {
  const task = await loadTask(taskId, projectPath);

  if (!task?.scanResultPath) {
    return null;
  }

  try {
    const contents = await fs.readFile(task.scanResultPath, "utf8");
    return JSON.parse(contents);
  } catch {
    return null;
  }
}

export async function savePartialPatchQueue(taskId: string, patches: unknown[], projectPath?: string): Promise<string> {
  await ensureTasksDir(projectPath);

  const dir = path.join(getTasksDir(projectPath), "results");
  await fs.mkdir(dir, { recursive: true });

  const resultPath = path.join(dir, `${taskId}-partial-patches.json`);
  await fs.writeFile(resultPath, JSON.stringify(patches, null, 2), "utf8");

  return resultPath;
}

export async function loadPartialPatches(taskId: string, projectPath?: string): Promise<unknown[] | null> {
  const dir = path.join(getTasksDir(projectPath), "results");
  const resultPath = path.join(dir, `${taskId}-partial-patches.json`);

  try {
    const contents = await fs.readFile(resultPath, "utf8");
    return JSON.parse(contents);
  } catch {
    return null;
  }
}

export async function appendTaskLog(
  taskId: string,
  logLine: { time: string; text: string; type: string },
  projectPath?: string
): Promise<void> {
  await ensureTasksDir(projectPath);

  const logDir = path.join(getTasksDir(projectPath), "logs");
  await fs.mkdir(logDir, { recursive: true });

  const logPath = path.join(logDir, `${taskId}.ndjson`);
  const line = JSON.stringify(logLine) + "\n";

  await fs.appendFile(logPath, line, "utf8");
}

export async function loadTaskLogs(
  taskId: string,
  projectPath?: string
): Promise<Array<{ time: string; text: string; type: string }>> {
  const logPath = path.join(getTasksDir(projectPath), "logs", `${taskId}.ndjson`);

  try {
    const contents = await fs.readFile(logPath, "utf8");
    return contents
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line) as { time: string; text: string; type: string });
  } catch {
    return [];
  }
}

export type PipelinePhase =
  | "loading"
  | "code-scan"
  | "dependency-check"
  | "ai-analysis"
  | "patch-engine"
  | "verification"
  | "completed"
  | "failed";

export interface PhaseTransition {
  phase: PipelinePhase;
  timestamp: string;
  progress: number;
  detail?: string;
}

export async function recordPhaseTransition(
  taskId: string,
  phase: PipelinePhase,
  progress: number,
  detail?: string,
  projectPath?: string
): Promise<void> {
  await ensureTasksDir(projectPath);

  const phaseDir = path.join(getTasksDir(projectPath), "phases");
  await fs.mkdir(phaseDir, { recursive: true });

  const phasePath = path.join(phaseDir, `${taskId}.ndjson`);
  const transition: PhaseTransition = {
    phase,
    timestamp: new Date().toISOString(),
    progress,
    detail,
  };

  await fs.appendFile(phasePath, JSON.stringify(transition) + "\n", "utf8");
}

export async function loadPhaseTransitions(
  taskId: string,
  projectPath?: string
): Promise<PhaseTransition[]> {
  const phasePath = path.join(getTasksDir(projectPath), "phases", `${taskId}.ndjson`);

  try {
    const contents = await fs.readFile(phasePath, "utf8");
    return contents
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line) as PhaseTransition);
  } catch {
    return [];
  }
}