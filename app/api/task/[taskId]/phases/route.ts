import { NextResponse } from "next/server";
import { loadTask, loadPhaseTransitions } from "@/lib/task-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await params;
  const task = await loadTask(taskId);

  if (!task) {
    return NextResponse.json(
      { error: "Task not found" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const phases = await loadPhaseTransitions(taskId);

  return NextResponse.json(
    { phases },
    { headers: { "Cache-Control": "no-store" } }
  );
}