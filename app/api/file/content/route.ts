import path from "node:path";
import fs from "node:fs/promises";
import { NextRequest } from "next/server";
import { normalizeBrowserPath } from "@/lib/file-browser";

const workspaceRoot = process.cwd();

function formatAbsolutePath(filePath: string) {
  return path.resolve(filePath).replace(/\\/g, "/");
}

function fromBrowserPath(requestedPath: string) {
  const normalized = normalizeBrowserPath(requestedPath || "");

  if (!normalized) {
    return "";
  }

  const wslDriveMatch = normalized.match(/^\/mnt\/([a-z])\/(.+)$/i);

  if (wslDriveMatch) {
    return `${wslDriveMatch[1].toUpperCase()}:/${wslDriveMatch[2]}`;
  }

  return normalized;
}

function resolveBrowserPath(requestedPath: string) {
  const normalized = fromBrowserPath(requestedPath);
  const resolved = normalized ? path.resolve(normalized) : path.resolve(workspaceRoot);

  return { normalizedPath: formatAbsolutePath(resolved), resolvedPath: resolved };
}

export async function GET(request: NextRequest) {
  const requestedPath = request.nextUrl.searchParams.get("path") ?? "";

  try {
    const { normalizedPath, resolvedPath } = resolveBrowserPath(requestedPath);

    const stat = await fs.stat(resolvedPath);

    if (!stat.isFile()) {
      return new Response(JSON.stringify({ error: "Not a file" }), { status: 400 });
    }

    const contents = await fs.readFile(resolvedPath, "utf8");

    return new Response(contents, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to read file";

    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
}
