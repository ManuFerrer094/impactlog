import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { WorkspaceSnapshot } from "./records";

export class WorkspaceError extends Error {}

export function getRootDir(): string {
  // The knowledge base lives outside the app and is read at build time.
  return path.resolve(
    /*turbopackIgnore: true*/ process.env.ENGINEERING_GROWTH_DIR ?? path.join(process.cwd(), "..", "engineering-growth"),
  );
}

export function resolveInside(root: string, relativePath: string): string {
  const absolute = path.resolve(root, ...relativePath.split("/"));
  if (!absolute.startsWith(root + path.sep)) {
    throw new WorkspaceError(`Ruta fuera de engineering-growth: ${relativePath}`);
  }
  return absolute;
}

async function exists(target: string): Promise<boolean> {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

export function formatLocalDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export async function assertWorkspaceRoot(): Promise<string> {
  const root = getRootDir();
  if (!(await exists(path.join(root, "README.md")))) {
    throw new WorkspaceError(
      `No se encontró engineering-growth en ${root}. Define ENGINEERING_GROWTH_DIR con la ruta correcta.`,
    );
  }
  return root;
}

export async function loadWorkspace(): Promise<WorkspaceSnapshot> {
  const root = await assertWorkspaceRoot();
  const adrEntries = await readdir(resolveInside(root, "engineering-practice/adr")).catch(() => [] as string[]);
  const adrNumbers = adrEntries
    .map((name) => /^(\d{4})-.+\.md$/.exec(name)?.[1])
    .filter((value): value is string => Boolean(value))
    .map(Number);

  return {
    today: formatLocalDate(new Date()),
    nextAdrNumber: Math.max(0, ...adrNumbers) + 1,
  };
}
