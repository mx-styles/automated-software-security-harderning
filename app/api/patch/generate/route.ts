import { buildPatchQueueFromScan, savePatchQueue, type GeneratedPatch } from "@/lib/patch";
import type { WorkspaceScanResult } from "@/lib/scan";
import { createTask, startTask, completeTask, failTask, getAbortController, savePartialPatchQueue, appendTaskLog, recordPhaseTransition } from "@/lib/task-manager";
import { emitEvent } from "@/lib/task-events";
import type { PipelinePhase } from "@/lib/task-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PatchStreamEvent =
  | { type: "log"; message: string }
  | { type: "phase"; phase: PipelinePhase; progress: number; detail?: string }
  | { type: "patch"; patch: GeneratedPatch }
  | { type: "done"; queueId: string; patchCount: number; validationErrors: string[] }
  | { type: "error"; error: string };

function encodeEvent(encoder: TextEncoder, event: PatchStreamEvent) {
  return encoder.encode(`${JSON.stringify(event)}\n`);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    scanResult?: WorkspaceScanResult;
    projectPath?: string;
    taskId?: string;
  };

  if (!body.scanResult) {
    return new Response(
      JSON.stringify({ error: "scanResult is required" }),
      { status: 400, headers: { "Cache-Control": "no-store", "Content-Type": "application/json" } }
    );
  }

  if (body.taskId) {
    const existingController = getAbortController(body.taskId);

    if (existingController) {
      existingController.abort();
    }
  }

  let taskId = body.taskId;

  if (!taskId) {
    const task = await createTask("patch-generate", {
      projectPath: body.projectPath ?? body.scanResult.targetPath,
    });

    taskId = task.taskId;
  }

  void startTask(taskId);

  const controller = getAbortController(taskId);

  if (!controller) {
    await failTask(taskId, "Failed to create abort controller");
    return new Response(
      JSON.stringify({ error: "Failed to create abort controller", taskId }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const encoder = new TextEncoder();
  let closed = false;
  const collectedPatches: GeneratedPatch[] = [];
  const projectPath = body.projectPath ?? body.scanResult!.targetPath;
  let patchCount = 0;

  const stream = new ReadableStream<Uint8Array>({
    start(streamController) {
      const send = (event: PatchStreamEvent) => {
        if (closed) {
          return;
        }

        try {
          streamController.enqueue(encodeEvent(encoder, event));

          if (event.type === "patch") {
            emitEvent(taskId!, { type: "patch", patch: event.patch });
            collectedPatches.push(event.patch);
            patchCount++;
            recordPhaseTransition(taskId!, "patch-engine", Math.min(95, patchCount * 15), `Generated ${patchCount} patches`, projectPath).catch(() => {});
          } else if (event.type === "log") {
            emitEvent(taskId!, { type: "scan_log", message: event.message });
            appendTaskLog(taskId!, {
              time: new Date().toLocaleTimeString("en-US", { hour12: false }),
              text: event.message,
              type: "ai",
            }, projectPath).catch(() => {});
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

      send({ type: "phase", phase: "ai-analysis", progress: 70, detail: "Normalizing findings and extracting context" });
      send({ type: "log", message: "Starting patch engine..." });

      void buildPatchQueueFromScan(
        body.scanResult!,
        {
          onPatch: async (patch) => {
            send({ type: "patch", patch });

            try {
              await savePartialPatchQueue(taskId!, [...collectedPatches], projectPath);
            } catch {
              // Incremental save failure is non-fatal.
            }
          },
          onLog: (message) => send({ type: "log", message }),
        },
        { taskId, projectPath }
      )
        .then(async (queue) => {
          try {
            await savePatchQueue(queue, projectPath);
          } catch {
            // Save failure handled below.
          }

          send({ type: "phase", phase: "verification", progress: 100, detail: `Validated ${queue.patches.length} patches` });

          send({
            type: "done",
            queueId: queue.queueId,
            patchCount: queue.patches.length,
            validationErrors: queue.validationErrors,
          });

          emitEvent(taskId!, {
            type: "done",
            queueId: queue.queueId,
            patchCount: queue.patches.length,
          });

          await completeTask(taskId!, projectPath);
          close();
        })
        .catch(async (error) => {
          const message = error instanceof Error ? error.message : "Unable to generate patches";

          if (controller.signal.aborted) {
            close();
            return;
          }

          send({ type: "phase", phase: "failed", progress: 0, detail: message });
          send({ type: "error", error: message });
          emitEvent(taskId!, { type: "error", error: message });
          await failTask(taskId!, message, projectPath);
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