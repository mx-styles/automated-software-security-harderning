export interface FileBrowserEntry {
  name: string;
  path: string;
  type: "file" | "folder";
  size: number | null;
  modifiedAt: string | null;
}

export interface FileBrowserResponse {
  currentPath: string;
  parentPath: string | null;
  entries: FileBrowserEntry[];
}

export const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".next",
  ".turbo",
  "build",
  "dist",
  "node_modules",
]);

export function normalizeBrowserPath(input: string) {
  return input.replace(/\\/g, "/").replace(/\/+/g, "/");
}

export function getParentBrowserPath(browserPath: string) {
  const normalizedPath = normalizeBrowserPath(browserPath);

  if (!normalizedPath) {
    return null;
  }

  const pathSegments = normalizedPath.split("/");

  pathSegments.pop();

  return pathSegments.length > 0 ? pathSegments.join("/") : "";
}

export function joinBrowserPath(basePath: string, segment: string) {
  return normalizeBrowserPath([basePath, segment].filter(Boolean).join("/"));
}

export function formatBrowserPath(browserPath: string) {
  const normalizedPath = normalizeBrowserPath(browserPath);

  return normalizedPath || "/";
}