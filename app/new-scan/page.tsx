"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";
import { Header } from "@/components/Header";
import { FileExplorer } from "@/components/new-scan/FileExplorer";
import { AnalysisParameters } from "@/components/new-scan/AnalysisParameters";
import { SeverityThreshold } from "@/components/new-scan/SeverityThreshold";
import { NotificationsPanel } from "@/components/new-scan/NotificationsPanel";

export default function NewScanPage() {
  const router = useRouter();
  const [severityLevel, setSeverityLevel] = useState("medium");
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);

  const handleInitiateScan = async () => {
    setIsLaunching(true);

    const existingScanTaskId = window.sessionStorage.getItem("active-scan-task-id");
    const existingPatchTaskId = window.sessionStorage.getItem("active-patch-task-id");

    const taskIdsToCancel = [existingScanTaskId, existingPatchTaskId].filter((id): id is string => id !== null);

    await Promise.allSettled(
      taskIdsToCancel.map(async (taskId) => {
        try {
          await fetch(`/api/task/${encodeURIComponent(taskId)}`, { method: "DELETE" });
        } catch {
          // Best-effort cancellation.
        }
      })
    );

    window.sessionStorage.removeItem("active-scan-task-id");
    window.sessionStorage.removeItem("active-patch-task-id");
    window.sessionStorage.removeItem("latest-scan-result");
    window.sessionStorage.removeItem("latest-patch-queue");

    sessionStorage.setItem(
      "latest-scan-request",
      JSON.stringify({
        path: selectedFolder ?? undefined,
        severityLevel,
        codeChecks: true,
        dependencyChecks: true,
      })
    );
    router.push("/pipeline");
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-surface overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar activePage="new-scan" />
        <main className="flex-1 flex flex-col min-w-0 h-full relative z-10">
          {/* Canvas */}
          <div className="flex-1 overflow-y-auto bg-background p-6 md:p-8 flex flex-col gap-6 pb-24">
            {/* Page Header */}
            <div className="flex flex-col gap-1">
              <h2 className="font-mono text-display-lg font-bold tracking-tight text-on-surface uppercase">
                NEW SECURITY SCAN
              </h2>
              <p className="text-body-lg text-on-surface-variant">
                Configure and launch a hardening analysis
              </p>
            </div>

            {/* Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Source & Options */}
              <div className="lg:col-span-8 flex flex-col gap-6">
                <FileExplorer onSelectedFolderChange={setSelectedFolder} />
                <AnalysisParameters />
              </div>

              {/* Right Column: Settings & Launch */}
              <div className="lg:col-span-4 flex flex-col gap-6">
                <SeverityThreshold
                  selectedLevel={severityLevel}
                  onSelect={setSeverityLevel}
                />
                <NotificationsPanel selectedFolder={selectedFolder} />

                {/* Launch Button */}
                <button
                  disabled={isLaunching}
                  onClick={handleInitiateScan}
                  className="w-full bg-primary text-background font-mono text-display-md py-4 px-6 uppercase tracking-wider font-bold border border-transparent hover:border-white transition-all shadow-[0_0_15px_rgba(0,212,255,0.4)] hover:shadow-[0_0_20px_rgba(0,212,255,0.6)] flex items-center justify-center gap-3 mt-auto disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-2xl">
                    {isLaunching ? "progress_activity" : "rocket_launch"}
                  </span>
                  {isLaunching ? "OPENING PIPELINE" : "INITIATE SCAN"}
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
