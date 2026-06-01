import { NextResponse } from "next/server";
import { runWorkspaceScan, loadLatestScanResult, type WorkspaceScanRequest } from "@/lib/scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const projectPath = searchParams.get("projectPath") ?? undefined;
    const result = await loadLatestScanResult(projectPath);

    if (!result) {
      return NextResponse.json(
        { error: "No persisted scan result found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load scan result";

    return NextResponse.json(
      { error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Partial<WorkspaceScanRequest> & {
      folderPath?: string;
    };

    const result = await runWorkspaceScan({
      path: body.path ?? body.folderPath,
      codeChecks: body.codeChecks,
      dependencyChecks: body.dependencyChecks,
    });

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to run scan";

    return NextResponse.json(
      { error: message },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}