"use client";

import { useEffect, useState } from "react";
import { PublicationError, waitForPublication, type PublicationStage } from "@/lib/publication";

const STAGE_LABELS: Record<PublicationStage, string> = {
  queued: "Esperando a que empiece la publicación…",
  building: "Construyendo y publicando la web…",
  deploying: "Actualizando la web…",
};

export interface PublishedCommit {
  sha: string;
  url: string;
}

export function PublicationProgress({ token, commit, title, target, fallbackLabel }: {
  token: string;
  commit: PublishedCommit;
  title: string;
  /** Absolute URL (including basePath) to load once the site includes the commit. */
  target: string;
  fallbackLabel: string;
}) {
  const [stage, setStage] = useState<PublicationStage>("queued");
  const [runUrl, setRunUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [seconds, setSeconds] = useState(0);
  // The browser and GitHub Pages cache pages for minutes; a new query string forces the fresh build.
  const freshTarget = `${target}${target.includes("?") ? "&" : "?"}v=${commit.sha.slice(0, 7)}`;

  useEffect(() => {
    const controller = new AbortController();
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    waitForPublication(token, commit.sha, (update) => {
      setStage(update.stage);
      setRunUrl(update.runUrl);
    }, controller.signal).then(() => {
      if (controller.signal.aborted) return;
      setDone(true);
      // A full load is required: client navigation would reuse the stale prerendered payload.
      window.location.replace(freshTarget);
    }).catch((reason) => {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? reason.message : "No se pudo comprobar la publicación.");
      if (reason instanceof PublicationError) setRunUrl(reason.runUrl);
    }).finally(() => clearInterval(timer));
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [token, commit.sha, freshTarget]);

  return (
    <section className="publication panel" aria-live="polite">
      <h2>{title}</h2>
      <ol className="publication-steps">
        <li className="done">Cambios guardados en GitHub · <a href={commit.url} target="_blank" rel="noreferrer">ver commit</a></li>
        <li className={done ? "done" : error ? "failed" : "active"}>
          {done ? "Web actualizada. Redirigiendo…" : error ?? STAGE_LABELS[stage]}
          {!done && !error && <span className="muted"> {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>}
        </li>
      </ol>
      {!done && !error && (
        <>
          <div className="progress" role="progressbar" aria-label="Publicando" />
          <p className="muted">GitHub tarda normalmente uno o dos minutos en publicar la web. No cierres esta página.</p>
        </>
      )}
      {(error || runUrl) && (
        <p className="actions">
          {runUrl && <a href={runUrl} target="_blank" rel="noreferrer">Ver la publicación en GitHub Actions</a>}
          {error && <a className="button" href={freshTarget}>{fallbackLabel}</a>}
        </p>
      )}
    </section>
  );
}
