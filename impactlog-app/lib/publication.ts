import { githubConfig } from "./github";

export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export type PublicationStage = "queued" | "building" | "deploying";

export interface PublicationUpdate {
  stage: PublicationStage;
  runUrl: string | null;
}

export class PublicationError extends Error {
  constructor(message: string, readonly runUrl: string | null) {
    super(message);
  }
}

const POLL_MS = 5_000;
const TIMEOUT_MS = 15 * 60_000;

async function fetchJson<T>(url: string, token?: string): Promise<T | null> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: token
        ? { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28" }
        : undefined,
    });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
  });
}

/** Resolves once the deployed site was built from `commitSha` or a later commit. */
export async function waitForPublication(
  token: string,
  commitSha: string,
  onUpdate: (update: PublicationUpdate) => void,
  signal: AbortSignal,
): Promise<void> {
  const repository = `https://api.github.com/repos/${githubConfig.owner}/${githubConfig.repository}`;
  const includesCommit = new Map<string, boolean>();
  const startedAt = Date.now();
  let runUrl: string | null = null;

  while (!signal.aborted) {
    const build = await fetchJson<{ sha: string | null }>(`${basePath}/build-info.json?t=${Date.now()}`);
    // Local builds have no commit; there is nothing to wait for.
    if (build && !build.sha) return;
    if (build?.sha === commitSha) return;
    if (build?.sha) {
      if (!includesCommit.has(build.sha)) {
        const comparison = await fetchJson<{ status: string }>(`${repository}/compare/${commitSha}...${build.sha}`, token);
        if (comparison) includesCommit.set(build.sha, comparison.status === "ahead" || comparison.status === "identical");
      }
      if (includesCommit.get(build.sha)) return;
    }

    const runs = await fetchJson<{ workflow_runs: { status: string; conclusion: string | null; html_url: string }[] }>(
      `${repository}/actions/runs?head_sha=${commitSha}&per_page=1`,
      token,
    );
    const run = runs?.workflow_runs[0];
    if (run) {
      runUrl = run.html_url;
      if (run.status === "completed" && run.conclusion === "failure") {
        throw new PublicationError("La publicación de la web ha fallado. Tus cambios están guardados en GitHub.", runUrl);
      }
    }
    onUpdate({
      stage: !run || run.status === "queued" || run.status === "waiting" || run.status === "pending"
        ? "queued"
        : run.status === "completed" ? "deploying" : "building",
      runUrl,
    });

    if (Date.now() - startedAt > TIMEOUT_MS) {
      throw new PublicationError("La web está tardando más de lo normal en actualizarse. Tus cambios están guardados en GitHub.", runUrl);
    }
    await sleep(POLL_MS, signal);
  }
}
