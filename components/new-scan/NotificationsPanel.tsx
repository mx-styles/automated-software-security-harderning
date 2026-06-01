"use client";

import { formatBrowserPath } from "@/lib/file-browser";

type NotificationsPanelProps = {
  selectedFolder: string | null;
};

export function NotificationsPanel({ selectedFolder }: NotificationsPanelProps) {
  const folderName = selectedFolder
    ? selectedFolder.replace(/[\\/]+$/, "").split(/[\\/]/).pop()
    : null;

  return (
    <section className="border border-outline-variant bg-surface-container-low flex flex-col">
      {/* Header */}
      <div className="border-b border-outline-variant bg-surface-container p-3">
        <h3 className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase flex items-center gap-2">
          <span className="material-symbols-outlined text-base text-primary">
            folder_open
          </span>
          SELECTED FOLDER
        </h3>
      </div>

      {/* Content */}
      <div className="p-3 flex flex-col gap-3">
        <div className="rounded border border-outline-variant bg-background p-3 flex flex-col gap-2">
          <span className="font-mono text-xs font-bold tracking-widest text-on-surface-variant uppercase">
            Folder name
          </span>
          <span className="text-sm text-on-surface break-all">
            {folderName ?? "No folder selected"}
          </span>
        </div>

        <div className="rounded border border-outline-variant bg-background p-3 flex flex-col gap-2">
          <span className="font-mono text-xs font-bold tracking-widest text-on-surface-variant uppercase">
            Absolute path
          </span>
          <span className="text-xs text-on-surface-variant break-all">
            {selectedFolder ? formatBrowserPath(selectedFolder) : "Select a folder to inspect it here."}
          </span>
        </div>

        <div className="rounded border border-dashed border-outline-variant p-3 text-xs text-on-surface-variant">
          Single-click a folder to select it, or double-click to open it.
        </div>
      </div>
    </section>
  );
}
