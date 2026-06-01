import { loadTask, loadTaskLogs, loadPhaseTransitions } from "@/lib/task-manager";
import { createEventStream, encodeStreamEvent } from "@/lib/task-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await params;
  const task = await loadTask(taskId);

  if (!task) {
    return new Response(
      JSON.stringify({ error: "Task not found" }),
      { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "application/json" } }
    );
  }

  const encoder = new TextEncoder();

  if (task.status === "completed" || task.status === "failed" || task.status === "cancelled") {
    const lines: string[] = [];

    const logs = await loadTaskLogs(taskId);
    for (const log of logs) {
      lines.push(JSON.stringify({ type: "log", line: log }));
    }

    const phases = await loadPhaseTransitions(taskId);
    for (const phase of phases) {
      lines.push(JSON.stringify({ type: "phase", phase: phase.phase, progress: phase.progress, detail: phase.detail }));
    }

    lines.push(JSON.stringify({
      type: "task_completed",
      data: {
        status: task.status,
        error: task.error,
      },
    }));

    return new Response(lines.join("\n") + "\n", {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "X-Task-Status": task.status,
      },
    });
  }

  const historicalLogs = await loadTaskLogs(taskId);
  const historicalPhases = await loadPhaseTransitions(taskId);
  const historicalLines: string[] = [];

  for (const phase of historicalPhases) {
    historicalLines.push(encodeStreamEvent({ type: "phase", phase: phase.phase, progress: phase.progress, detail: phase.detail }));
  }

  for (const log of historicalLogs) {
    historicalLines.push(encodeStreamEvent({ type: "log", line: log }));
  }

  const liveStream = createEventStream(taskId);

  const combinedStream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const line of historicalLines) {
        controller.enqueue(encoder.encode(line));
      }

      const reader = liveStream.getReader();

      const pump = async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();

            if (done) {
              break;
            }

            controller.enqueue(value);
          }
        } catch {
          // Stream was cancelled.
        } finally {
          controller.close();
        }
      };

      void pump();
    },
  });

  return new Response(combinedStream, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "X-Task-Id": taskId,
      "X-Task-Status": task.status,
    },
  });
}