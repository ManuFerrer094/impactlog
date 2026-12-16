import { isValidDate, type PlannedFile } from "./records";

export interface GitHubConfig {
  owner: string;
  repository: string;
  branch: string;
}

export const githubConfig: GitHubConfig = {
  owner: process.env.NEXT_PUBLIC_GITHUB_OWNER ?? "",
  repository: process.env.NEXT_PUBLIC_GITHUB_REPOSITORY ?? "impactlog",
  branch: process.env.NEXT_PUBLIC_GITHUB_BRANCH ?? "main",
};

export class GitHubError extends Error {}

// Pre-fills the fine-grained token form; GitHub cannot pre-select the repository, so the user still picks it.
export const tokenCreationUrl = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: "ImpactLog",
  description: "Escritura desde ImpactLog",
  ...(githubConfig.owner ? { target_name: githubConfig.owner } : {}),
  expires_in: "90",
  contents: "write",
})}`;

const MISSING_WRITE_PERMISSION =
  "El token no tiene permiso de escritura. Edítalo en GitHub y, en Repository permissions, cambia Contents a «Read and write».";

async function request<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    if (response.status === 403 && /not accessible by personal access token/i.test(body?.message ?? "")) {
      throw new GitHubError(MISSING_WRITE_PERMISSION);
    }
    throw new GitHubError(body?.message ?? `GitHub respondió con el estado ${response.status}.`);
  }
  return response.json() as Promise<T>;
}

function encodeBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decodeBase64(value: string): string {
  return new TextDecoder().decode(
    Uint8Array.from(atob(value.replace(/\s/g, "")), (character) => character.charCodeAt(0)),
  );
}

function assertRelativeDocumentPath(relativePath: string): void {
  if (!relativePath.endsWith(".md") || relativePath.split("/").some((part) => !part || part === ".." || part === ".")) {
    throw new GitHubError("La ruta del documento no es válida.");
  }
}

export async function validateGitHubAccess(token: string, config = githubConfig): Promise<string> {
  if (!config.owner || !config.repository) throw new GitHubError("El build no identifica el repositorio de GitHub.");
  const user = await request<{ login: string }>(token, "/user");
  const repositoryPath = `/repos/${config.owner}/${config.repository}`;
  const repository = await request<{ permissions?: { push?: boolean } }>(token, repositoryPath).catch((error) => {
    throw error instanceof GitHubError && /not found/i.test(error.message)
      ? new GitHubError(`El token no tiene acceso a ${config.owner}/${config.repository}. En Repository access, elige «Only select repositories» y añade este repositorio.`)
      : error;
  });
  if (!repository.permissions?.push) throw new GitHubError(MISSING_WRITE_PERMISSION);
  // `permissions` reflects the user, not the token, so a read-only token would pass; an unreferenced blob proves write access without changing the repository.
  await request(token, `${repositoryPath}/git/blobs`, {
    method: "POST",
    body: JSON.stringify({ content: "impactlog-write-check\n", encoding: "utf-8" }),
  });
  return user.login;
}

export async function commitFiles(
  token: string,
  files: PlannedFile[],
  config = githubConfig,
): Promise<{ sha: string; url: string }> {
  const refPath = `/repos/${config.owner}/${config.repository}/git/ref/heads/${encodeURIComponent(config.branch)}`;
  const ref = await request<{ object: { sha: string } }>(token, refPath);
  const baseSha = ref.object.sha;
  const baseCommit = await request<{ tree: { sha: string } }>(
    token,
    `/repos/${config.owner}/${config.repository}/git/commits/${baseSha}`,
  );
  const currentTree = await request<{ tree: { path: string }[] }>(
    token,
    `/repos/${config.owner}/${config.repository}/git/trees/${baseCommit.tree.sha}?recursive=1`,
  );
  const existingPaths = new Set(currentTree.tree.map((entry) => entry.path));
  for (const file of files) {
    const repositoryPath = `engineering-growth/${file.relativePath}`;
    if (file.mode === "create" && existingPaths.has(repositoryPath)) {
      throw new GitHubError(`Ya existe ${file.relativePath}. Espera a que se actualice la web y vuelve a intentarlo.`);
    }
    if (file.mode === "append" && !existingPaths.has(repositoryPath)) {
      throw new GitHubError(`No existe ${file.relativePath} en el fork.`);
    }
  }

  const treeEntries: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  for (const file of files) {
    let content = file.content;
    if (file.mode === "append") {
      const current = await request<{ content: string; encoding: string }>(
        token,
        `/repos/${config.owner}/${config.repository}/contents/engineering-growth/${file.relativePath}?ref=${encodeURIComponent(config.branch)}`,
      );
      if (current.encoding !== "base64") throw new GitHubError(`No se pudo leer ${file.relativePath}.`);
      const decoded = decodeBase64(current.content);
      content = `${decoded.trimEnd()}\n\n${file.content}`;
    }
    const blob = await request<{ sha: string }>(
      token,
      `/repos/${config.owner}/${config.repository}/git/blobs`,
      { method: "POST", body: JSON.stringify({ content: encodeBase64(content), encoding: "base64" }) },
    );
    treeEntries.push({ path: `engineering-growth/${file.relativePath}`, mode: "100644", type: "blob", sha: blob.sha });
  }

  const tree = await request<{ sha: string }>(token, `/repos/${config.owner}/${config.repository}/git/trees`, {
    method: "POST",
    body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: treeEntries }),
  });
  const commit = await request<{ sha: string; html_url: string }>(
    token,
    `/repos/${config.owner}/${config.repository}/git/commits`,
    {
      method: "POST",
      body: JSON.stringify({
        message: files.length === 1 ? `Añadir ${files[0].kind}` : `Añadir registro con ${files.length} documentos`,
        tree: tree.sha,
        parents: [baseSha],
      }),
    },
  );
  try {
    await request(token, refPath.replace("/git/ref/", "/git/refs/"), { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
  } catch (error) {
    throw new GitHubError(
      error instanceof GitHubError && /fast forward|422/i.test(error.message)
        ? "El repositorio cambió mientras guardabas. Recarga la página e inténtalo de nuevo."
        : error instanceof Error ? error.message : "No se pudo actualizar la rama.",
    );
  }
  return {
    sha: commit.sha,
    url: `https://github.com/${config.owner}/${config.repository}/commit/${commit.sha}`,
  };
}

const CAREER_HEADING = /^## (\d{4}-\d{2}-\d{2}) - .+?\s*$/;
const STALE_DOCUMENT = "El registro ha cambiado en GitHub desde que se generó la web. Espera a que se actualice y vuelve a intentarlo.";

function normalizeMarkdown(value: string): string {
  return value.replace(/\r\n?/g, "\n").trimEnd();
}

// Boundaries must match readDocument in dashboard.ts so the edited range is exactly the one displayed.
function replaceCareerEntry(content: string, entryIndex: number, expected: string, replacement: string | null): string {
  const lines = normalizeMarkdown(content).split("\n");
  const starts = lines.flatMap((line, index) => {
    const match = CAREER_HEADING.exec(line);
    return match && isValidDate(match[1]) ? [index] : [];
  });
  const start = starts[entryIndex];
  if (start === undefined) throw new GitHubError(STALE_DOCUMENT);
  const next = lines.findIndex((line, index) => index > start && /^## /.test(line));
  const end = next < 0 ? lines.length : next;
  if (lines.slice(start, end).join("\n").trimEnd() !== normalizeMarkdown(expected)) throw new GitHubError(STALE_DOCUMENT);
  const before = lines.slice(0, start).join("\n").trimEnd();
  const after = lines.slice(end).join("\n").trim();
  const parts = [before, replacement?.trim() ?? "", after].filter(Boolean);
  return `${parts.join("\n\n")}\n`;
}

export async function mutateDocument(
  token: string,
  relativePath: string,
  entryIndex: number | null,
  expected: string,
  replacement: string | null,
  config = githubConfig,
): Promise<{ sha: string; url: string }> {
  assertRelativeDocumentPath(relativePath);
  if (replacement !== null && !replacement.trim()) throw new GitHubError("El documento no puede quedar vacío.");

  const repositoryPath = `engineering-growth/${relativePath}`;
  const refPath = `/repos/${config.owner}/${config.repository}/git/ref/heads/${encodeURIComponent(config.branch)}`;
  const ref = await request<{ object: { sha: string } }>(token, refPath);
  const baseSha = ref.object.sha;
  const baseCommit = await request<{ tree: { sha: string } }>(
    token,
    `/repos/${config.owner}/${config.repository}/git/commits/${baseSha}`,
  );
  const current = await request<{ content: string; encoding: string }>(
    token,
    `/repos/${config.owner}/${config.repository}/contents/${repositoryPath}?ref=${encodeURIComponent(config.branch)}`,
  );
  if (current.encoding !== "base64") throw new GitHubError(`No se pudo leer ${relativePath}.`);

  const currentContent = decodeBase64(current.content);
  let nextContent = replacement;
  if (entryIndex !== null) {
    nextContent = replaceCareerEntry(currentContent, entryIndex, expected, replacement);
  } else if (normalizeMarkdown(currentContent) !== normalizeMarkdown(expected)) {
    throw new GitHubError(STALE_DOCUMENT);
  }

  let treeEntry: { path: string; mode: "100644"; type: "blob"; sha: string | null };
  if (nextContent === null) {
    treeEntry = { path: repositoryPath, mode: "100644", type: "blob", sha: null };
  } else {
    const blob = await request<{ sha: string }>(token, `/repos/${config.owner}/${config.repository}/git/blobs`, {
      method: "POST",
      body: JSON.stringify({ content: encodeBase64(`${nextContent.trimEnd()}\n`), encoding: "base64" }),
    });
    treeEntry = { path: repositoryPath, mode: "100644", type: "blob", sha: blob.sha };
  }

  const tree = await request<{ sha: string }>(token, `/repos/${config.owner}/${config.repository}/git/trees`, {
    method: "POST",
    body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: [treeEntry] }),
  });
  const action = replacement === null ? "Eliminar" : "Editar";
  const commit = await request<{ sha: string }>(token, `/repos/${config.owner}/${config.repository}/git/commits`, {
    method: "POST",
    body: JSON.stringify({ message: `${action} ${relativePath}`, tree: tree.sha, parents: [baseSha] }),
  });
  try {
    await request(token, refPath.replace("/git/ref/", "/git/refs/"), { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
  } catch (error) {
    throw new GitHubError(
      error instanceof GitHubError && /fast forward|422/i.test(error.message)
        ? "El repositorio cambió mientras guardabas. Recarga la página e inténtalo de nuevo."
        : error instanceof Error ? error.message : "No se pudo actualizar la rama.",
    );
  }
  return { sha: commit.sha, url: `https://github.com/${config.owner}/${config.repository}/commit/${commit.sha}` };
}
