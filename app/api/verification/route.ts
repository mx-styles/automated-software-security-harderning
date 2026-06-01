import { NextResponse } from "next/server";
import { loadLatestPatchQueue, type GeneratedPatch } from "@/lib/patch";
import { loadLatestScanResult } from "@/lib/scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [patchQueue, scanResult] = await Promise.all([
      loadLatestPatchQueue().catch(() => null),
      loadLatestScanResult(),
    ]);

    if (!patchQueue) {
      return NextResponse.json({
        appliedPatches: [],
        remainingPatches: [],
        beforeIssues: 0,
        afterIssues: 0,
        totalPatches: 0,
        appliedCount: 0,
        remainingCount: 0,
      });
    }

    const patches = patchQueue.patches ?? [];
    const appliedPatches = patches.filter((p: GeneratedPatch) => p.status === "Applied");
    const remainingPatches = patches.filter((p: GeneratedPatch) => p.status !== "Applied");

    const beforeIssues = scanResult?.summary.totalIssues ?? 0;
    const afterIssues = Math.max(0, beforeIssues - appliedPatches.length);

    return NextResponse.json({
      appliedPatches: appliedPatches.map((p: GeneratedPatch) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        severity: p.severity,
        status: p.status,
        affectedFiles: p.affectedFiles,
        explanation: p.explanation,
      })),
      remainingPatches: remainingPatches.map((p: GeneratedPatch) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        severity: p.severity,
        status: p.status,
        affectedFiles: p.affectedFiles,
        explanation: p.explanation,
      })),
      beforeIssues,
      afterIssues,
      totalPatches: patches.length,
      appliedCount: appliedPatches.length,
      remainingCount: remainingPatches.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load verification data";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
