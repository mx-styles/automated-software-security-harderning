import { runWorkspaceScan, type ScanLogLine, type WorkspaceScanRequest } from "@/lib/scan";
import { createTask, startTask, completeTask, failTask, saveScanResult, getAbortController, appendTaskLog, recordPhaseTransition } from "@/lib/task-manager";
import { emitEvent } from "@/lib/task-events";
import type { PipelinePhase } from "@/lib/task-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LiveScanEvent =
  | { type: "log"; line: ScanLogLine }
  | { type: "phase"; phase: PipelinePhase; progress: number; detail?: string }
  | { type: "result"; result: Awaited<ReturnType<typeof runWorkspaceScan>> }
  | { type: "error"; error: string };

function encodeEvent(encoder: TextEncoder, event: LiveScanEvent) {
  return encoder.encode(`${JSON.stringify(event)}\n`);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Partial<WorkspaceScanRequest> & {
    folderPath?: string;
    taskId?: string;
  };

  if (body.taskId) {
    const existingController = getAbortController(body.taskId);

    if (existingController) {
      existingController.abort();
    }
  }

  let taskId = body.taskId;

  if (!taskId) {
    const task = await createTask("scan", {
      path: body.path ?? body.folderPath,
      codeChecks: String(body.codeChecks ?? true),
      dependencyChecks: String(body.dependencyChecks ?? true),
    });

    taskId = task.taskId;
  }

  void startTask(taskId);
  const controller = getAbortController(taskId);

  if (!controller) {
    const task = await failTask(taskId, "Failed to create abort controller");
    return new Response(
      JSON.stringify({ error: "Failed to create abort controller", taskId: task.taskId }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const projectPath = body.path ?? body.folderPath;
  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(streamController) {
      const send = (event: LiveScanEvent) => {
        if (closed) {
          return;
        }

        try {
          streamController.enqueue(encodeEvent(encoder, event));

          if (event.type === "log") {
            emitEvent(taskId!, { type: "log", line: event.line });
            appendTaskLog(taskId!, event.line, projectPath).catch(() => {});
          } else if (event.type === "phase") {
            emitEvent(taskId!, { type: "phase", phase: event.phase, progress: event.progress, detail: event.detail });
            recordPhaseTransition(taskId!, event.phase, event.progress, event.detail, projectPath).catch(() => {});
          }
        } catch {
          closed = true;
        }
      };

      const close = () => {
        if (closed) {
          return;
        }

        closed = true;

        try {
          streamController.close();
        } catch {
          // Stream may already be closed.
        }
      };

      send({ type: "phase", phase: "loading", progress: 100, detail: "Source code loaded" });

      void runWorkspaceScan(
        {
          path: body.path ?? body.folderPath,
          codeChecks: body.codeChecks,
          dependencyChecks: body.dependencyChecks,
        },
        {
          onLog: (line) => {
            const text = line.text ?? "";

            if (text.includes("Running Code Pattern Scan")) {
              send({ type: "phase", phase: "code-scan", progress: 10, detail: "Running semgrep analysis" });
            }

            if (text.includes("Code Pattern Scan complete")) {
              send({ type: "phase", phase: "code-scan", progress: 100, detail: "Code scan complete" });
            }

            if (text.includes("Running OWASP Dependency-Check")) {
              send({ type: "phase", phase: "dependency-check", progress: 10, detail: "Running dependency analysis" });
            }

            if (text.includes("Dependency-Check complete")) {
              send({ type: "phase", phase: "dependency-check", progress: 100, detail: "Dependency check complete" });
            }

            send({ type: "log", line });
          },
          signal: controller.signal,
        }
      )
        .then(async (result) => {
          try {
            await saveScanResult(taskId!, result);
          } catch {
            // Persistence failure is non-fatal.
          }

          send({ type: "phase", phase: "ai-analysis", progress: 70, detail: "Preparing findings for patch generation" });
          send({ type: "result", result });
          emitEvent(taskId!, { type: "result", result });
          await completeTask(taskId!);
          close();
        })
        .catch(async (error) => {
          const message = error instanceof Error ? error.message : "Unable to run scan";

          if (controller.signal.aborted) {
            close();
            return;
          }

          send({ type: "phase", phase: "failed", progress: 0, detail: message });
          send({ type: "error", error: message });
          emitEvent(taskId!, { type: "error", error: message });
          await failTask(taskId!, message);
          close();
        });
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "X-Task-Id": taskId,
    },
  });
}