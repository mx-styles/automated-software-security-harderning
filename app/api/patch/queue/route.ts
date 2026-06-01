import { NextResponse } from "next/server";
import { loadLatestPatchQueue } from "@/lib/patch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const projectPath = searchParams.get("projectPath") ?? undefined;
    const queue = await loadLatestPatchQueue(projectPath);

    return NextResponse.json(
      { queue },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load patch queue";

    return NextResponse.json(
      { error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
