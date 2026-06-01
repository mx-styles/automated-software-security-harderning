import path from "node:path";
import fs from "node:fs/promises";
import { NextRequest } from "next/server";
import {
  IGNORED_DIRECTORIES,
  normalizeBrowserPath,
  type FileBrowserEntry,
} from "@/lib/file-browser";

const workspaceRoot = process.cwd();

function formatAbsolutePath(filePath: string) {
  return path.resolve(filePath).replace(/\\/g, "/");
}

function resolveBrowserPath(requestedPath: string) {
  const normalizedPath = normalizeBrowserPath(requestedPath);
  const resolvedPath = normalizedPath ? path.resolve(normalizedPath) : path.resolve(workspaceRoot);

  return { normalizedPath: formatAbsolutePath(resolvedPath), resolvedPath };
}

export async function GET(request: NextRequest) {
  const requestedPath = request.nextUrl.searchParams.get("path") ?? "";

  try {
    const { normalizedPath, resolvedPath } = resolveBrowserPath(requestedPath);
    const directoryEntries = await fs.readdir(resolvedPath, { withFileTypes: true });

    const entries = await Promise.all(
      directoryEntries.map(async (entry): Promise<FileBrowserEntry | null> => {
        if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) {
          return null;
        }

        const entryPath = formatAbsolutePath(path.join(resolvedPath, entry.name));

        if (entry.isDirectory()) {
          return {
            name: entry.name,
            path: entryPath,
            type: "folder",
            size: null,
            modifiedAt: null,
          };
        }

        const stats = await fs.stat(path.join(resolvedPath, entry.name));

        return {
          name: entry.name,
          path: entryPath,
          type: "file",
          size: stats.size,
          modifiedAt: stats.mtime.toISOString(),
        };
      })
    );

    const sortedEntries = entries
      .filter((entry): entry is FileBrowserEntry => entry !== null)
      .sort((firstEntry, secondEntry) => {
        if (firstEntry.type !== secondEntry.type) {
          return firstEntry.type === "folder" ? -1 : 1;
        }

        return firstEntry.name.localeCompare(secondEntry.name);
      });

    return Response.json(
      {
        currentPath: normalizedPath,
        parentPath: normalizedPath ? formatAbsolutePath(path.dirname(resolvedPath)) : null,
        entries: sortedEntries,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to read directory";

    return Response.json(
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