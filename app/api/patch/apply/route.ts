import { NextResponse } from "next/server";
import { applyApprovedPatches, loadLatestPatchQueue } from "@/lib/patch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      approvedPatchIds?: string[];
      projectPath?: string;
    };

    const approvedPatchIds = body.approvedPatchIds ?? [];

    if (approvedPatchIds.length === 0) {
      return NextResponse.json(
        { error: "approvedPatchIds must contain at least one patch id" },
        {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const queue = await loadLatestPatchQueue(body.projectPath);
    const result = await applyApprovedPatches(body.projectPath ?? queue.targetPath, queue, approvedPatchIds);

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to apply patches";

    return NextResponse.json(
      { error: message },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
