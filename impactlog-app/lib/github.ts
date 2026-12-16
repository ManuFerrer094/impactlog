import type { PlannedFile } from "./records";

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

export async function validateGitHubAccess(token: string, config = githubConfig): Promise<string> {
  if (!config.owner || !config.repository) throw new GitHubError("El build no identifica el repositorio de GitHub.");
  const user = await request<{ login: string }>(token, "/user");
  const repository = await request<{ permissions?: { push?: boolean } }>(
    token,
    `/repos/${config.owner}/${config.repository}`,
  );
  if (!repository.permissions?.push) throw new GitHubError("El token no tiene permiso de escritura en este fork.");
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
      const decoded = new TextDecoder().decode(Uint8Array.from(atob(current.content.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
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
    await request(token, refPath, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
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
