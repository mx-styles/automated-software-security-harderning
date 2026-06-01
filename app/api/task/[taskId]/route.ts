import { NextResponse } from "next/server";
import { loadTask, cancelTask } from "@/lib/task-manager";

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

  return NextResponse.json(
    { task },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(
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

  if (task.status !== "running" && task.status !== "pending") {
    return NextResponse.json(
      { error: `Cannot cancel task in status: ${task.status}` },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const cancelledTask = await cancelTask(taskId);

  return NextResponse.json(
    { task: cancelledTask },
    { headers: { "Cache-Control": "no-store" } }
  );
}