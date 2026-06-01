"use client";

import { useEffect, useState } from "react";
import {
  formatBrowserPath,
  getParentBrowserPath,
  type FileBrowserEntry,
  type FileBrowserResponse,
} from "@/lib/file-browser";

function formatFileSize(size: number | null) {
  if (size === null) {
    return "--";
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(size < 10_240 ? 1 : 0)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

type FileExplorerProps = {
  onSelectedFolderChange?: (path: string | null) => void;
};

export function FileExplorer({ onSelectedFolderChange }: FileExplorerProps) {
  const [currentPath, setCurrentPath] = useState("");
  const [entries, setEntries] = useState<FileBrowserEntry[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDirectory() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await fetch(
          `/api/file-browser${currentPath ? `?path=${encodeURIComponent(currentPath)}` : ""}`,
          {
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          const payload = (await response.json()) as Partial<FileBrowserResponse> & {
            error?: string;
          };

          throw new Error(payload.error ?? "Unable to load files");
        }

        const payload = (await response.json()) as FileBrowserResponse;

        setEntries(payload.entries);
        if (!currentPath && payload.currentPath) {
          setCurrentPath(payload.currentPath);
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setErrorMessage(error instanceof Error ? error.message : "Unable to load files");
        setEntries([]);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadDirectory();

    return () => {
      controller.abort();
    };
  }, [currentPath]);

  const handleFolderSelect = (path: string) => {
    setSelectedFolder(path);
    onSelectedFolderChange?.(path);
  };

  const handleFolderNavigate = (path: string) => {
    setCurrentPath(path);
  };

  const handleParentFolder = () => {
    const parentPath = getParentBrowserPath(currentPath);

    if (parentPath === null) {
      return;
    }

    setCurrentPath(parentPath);
  };

  const renderEntry = (entry: FileBrowserEntry) => {
    const isSelected = selectedFolder === entry.path;

    if (entry.type === "folder") {
      return (
        <button
          key={entry.path}
          type="button"
          onClick={() => handleFolderSelect(entry.path)}
          onDoubleClick={() => handleFolderNavigate(entry.path)}
          className={`flex items-center justify-between p-2 cursor-pointer group transition-all border text-left ${
            isSelected
              ? "bg-primary-container/5 border-primary/30 hover:border-primary"
              : "hover:bg-surface-variant border-transparent hover:border-outline-variant"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="material-symbols-outlined text-outline text-lg">
              folder
            </span>
            <span
              className={`truncate ${
                isSelected
                  ? "text-primary font-semibold"
                  : "text-on-surface group-hover:text-primary"
              }`}
            >
              {entry.name}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-outline text-xs">folder</span>
            <span className="material-symbols-outlined text-sm text-primary">
              {isSelected ? "check_circle" : "radio_button_unchecked"}
            </span>
          </div>
        </button>
      );
    }

    return (
      <div
        key={entry.path}
        className="flex items-center justify-between p-2 border border-transparent text-left opacity-90"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="material-symbols-outlined text-outline text-lg">
            description
          </span>
          <span className="transition-colors truncate text-on-surface group-hover:text-primary">
            {entry.name}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-outline text-xs">{formatFileSize(entry.size)}</span>
          <span className="text-outline text-xs">file</span>
        </div>
      </div>
    );
  };

  return (
    <section className="border border-outline-variant bg-surface-container-low flex flex-col">
      {/* Header */}
      <div className="border-b border-outline-variant bg-surface-container p-3 flex items-center justify-between">
        <div className="flex flex-col gap-1 min-w-0">
          <h3 className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-primary">
              folder_open
            </span>
            SOURCE CODE BROWSER
          </h3>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="font-mono text-xs text-on-surface-variant text-right uppercase tracking-widest">
            Selected folder
          </span>
          <span className="font-mono text-xs text-on-surface truncate text-right max-w-64">
            {selectedFolder ? formatBrowserPath(selectedFolder) : "No folder selected"}
          </span>
        </div>
      </div>

      {/* File Browser */}
      <div className="h-72 flex flex-col">
        {/* Current path */}
        <div className="px-3 py-2 border-b border-outline-variant bg-surface-container-lowest font-mono text-xs flex items-center gap-2 text-on-surface-variant">
          <span className="flex-1 min-w-0 truncate text-left overflow-hidden [direction:rtl] [unicode-bidi:plaintext]">
            {currentPath || formatBrowserPath(currentPath)}
          </span>
          <button
            type="button"
            onClick={handleParentFolder}
            className="ml-auto inline-flex items-center gap-2 rounded px-2 py-1 font-mono text-xs uppercase tracking-widest text-primary transition-colors hover:bg-surface-variant hover:text-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-sm">arrow_upward</span>
          </button>
        </div>

        {/* File List */}
        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-1 font-mono text-sm">
          {isLoading ? (
            <div className="flex h-full items-center justify-center text-on-surface-variant text-xs uppercase tracking-[0.2em]">
              Loading live file tree...
            </div>
          ) : errorMessage ? (
            <div className="flex h-full items-center justify-center text-error text-xs text-center px-4">
              {errorMessage}
            </div>
          ) : entries.length === 0 ? (
            <div className="flex h-full items-center justify-center text-on-surface-variant text-xs uppercase tracking-[0.2em] text-center px-4">
              No files found in this directory.
            </div>
          ) : (
            entries.map((entry) => renderEntry(entry))
          )}
        </div>
      </div>
    </section>
  );
}
