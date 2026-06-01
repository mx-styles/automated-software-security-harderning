import { NextResponse } from "next/server";
import { loadScanResult } from "@/lib/task-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await params;
  const scanResult = await loadScanResult(taskId);

  if (!scanResult) {
    return NextResponse.json(
      { error: "Scan result not found" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { scanResult },
    { headers: { "Cache-Control": "no-store" } }
  );
}
