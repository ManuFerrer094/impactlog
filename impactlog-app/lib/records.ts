export const DOCUMENT_KINDS = [
  "journal",
  "monthlyReview",
  "adr",
  "investigation",
  "aiExperiment",
  "knowledge",
  "contribution",
  "leadership",
  "achievement",
] as const;

export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const ADR_STATUSES = ["proposed", "accepted", "rejected", "superseded"] as const;

export const ADR_STATUS_LABELS: Record<AdrStatus, string> = {
  proposed: "Propuesto",
  accepted: "Aceptado",
  rejected: "Rechazado",
  superseded: "Sustituido",
};

export type AdrStatus = (typeof ADR_STATUSES)[number];

export interface SectionDefinition {
  heading: string;
  hint: string;
}

export interface WorkspaceSnapshot {
  today: string;
  nextAdrNumber: number;
  topics: string[];
  sections: Record<DocumentKind, SectionDefinition[]>;
}

export interface DocumentDraft {
  id: string;
  kind: DocumentKind;
  title: string;
  status: AdrStatus;
  topic: string;
  tags: string;
  sections: Record<string, string>;
}

export interface RecordDraft {
  date: string;
  documents: DocumentDraft[];
}

export interface SaveRecordInput extends RecordDraft {
  privacyConfirmed: boolean;
}

export type WriteMode = "create" | "append";

export interface PlannedFile {
  documentId: string;
  kind: DocumentKind;
  relativePath: string;
  mode: WriteMode;
  content: string;
}

export interface RecordPlan {
  files: PlannedFile[];
  errors: string[];
}

export type SaveResult =
  | { ok: true; files: { relativePath: string; mode: WriteMode }[] }
  | { ok: false; errors: string[] };

export const LIMITS = { documents: 20, title: 120, section: 20_000, tags: 10, tagsInput: 300 } as const;

interface KindMeta {
  label: string;
  destination: string;
  requiresTitle: boolean;
  singleton: boolean;
  /** Value of the `type` frontmatter field; null for entries appended to career files. */
  frontmatterType: string | null;
}

export const KIND_META: Record<DocumentKind, KindMeta> = {
  journal: {
    label: "Entrada de diario",
    destination: "journal/YYYY/MM/",
    requiresTitle: true,
    singleton: false,
    frontmatterType: "journal",
  },
  monthlyReview: {
    label: "Revisión mensual",
    destination: "journal/YYYY/MM/",
    requiresTitle: false,
    singleton: true,
    frontmatterType: "monthly-review",
  },
  adr: {
    label: "ADR",
    destination: "engineering-practice/adr/",
    requiresTitle: true,
    singleton: false,
    frontmatterType: "adr",
  },
  investigation: {
    label: "Investigación técnica",
    destination: "engineering-practice/investigations/",
    requiresTitle: true,
    singleton: false,
    frontmatterType: "investigation",
  },
  aiExperiment: {
    label: "Experimento con IA",
    destination: "engineering-practice/ai-experiments/",
    requiresTitle: true,
    singleton: false,
    frontmatterType: "ai-experiment",
  },
  knowledge: {
    label: "Nota de conocimiento",
    destination: "technical-knowledge/<topic>/",
    requiresTitle: true,
    singleton: false,
    frontmatterType: "knowledge",
  },
  contribution: {
    label: "Contribución técnica",
    destination: "career-development/technical-contributions.md",
    requiresTitle: true,
    singleton: false,
    frontmatterType: null,
  },
  leadership: {
    label: "Reflexión de liderazgo",
    destination: "career-development/leadership-reflections.md",
    requiresTitle: true,
    singleton: false,
    frontmatterType: null,
  },
  achievement: {
    label: "Logro",
    destination: "career-development/achievements.md",
    requiresTitle: true,
    singleton: false,
    frontmatterType: null,
  },
};

const APPEND_TARGETS: Partial<Record<DocumentKind, string>> = {
  contribution: "career-development/technical-contributions.md",
  leadership: "career-development/leadership-reflections.md",
  achievement: "career-development/achievements.md",
};

export function isValidDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    year >= 2000 &&
    year <= 2100 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isInLastWeekOfMonth(value: string): boolean {
  if (!isValidDate(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day + 7 > daysInMonth;
}

export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

export function parseTags(input: string): string[] {
  return [...new Set(input.split(",").map(slugify).filter(Boolean))];
}

export interface Frontmatter {
  data: Record<string, string | string[]>;
  body: string;
}

export function parseFrontmatter(content: string): Frontmatter {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(content);
  if (!match) return { data: {}, body: content };

  const data: Record<string, string | string[]> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([A-Za-z][\w-]*):\s*(.*?)\s*$/.exec(line.replace(/\s+#.*$/, ""));
    if (!field) continue;
    const list = /^\[(.*)\]$/.exec(field[2]);
    data[field[1]] = list
      ? list[1]
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : field[2];
  }
  return { data, body: content.slice(match[0].length) };
}

function renderFrontmatter(fields: [string, string | string[] | null][]): string {
  const lines = fields
    .filter((field): field is [string, string | string[]] => field[1] !== null && field[1].length > 0)
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? `[${value.join(", ")}]` : value}`);
  return `---\n${lines.join("\n")}\n---\n\n`;
}

function normalizeTitle(title: string): string {
  return title.replace(/\s+/g, " ").trim();
}

function normalizeBody(body: string): string {
  return body.replace(/\r\n?/g, "\n").trim();
}

function indentContinuation(body: string): string {
  return body
    .split("\n")
    .map((line, index) => (index === 0 || !line ? line : `  ${line}`))
    .join("\n");
}

interface FilledSection {
  heading: string;
  body: string;
}

function renderSections(sections: FilledSection[], level: "##" | "###"): string {
  return sections.map((section) => `${level} ${section.heading}\n\n${section.body}`).join("\n\n");
}

function renderDocument(
  kind: DocumentKind,
  title: string,
  date: string,
  status: AdrStatus,
  tags: string[],
  sections: FilledSection[],
): string {
  const frontmatter = renderFrontmatter([
    ["type", KIND_META[kind].frontmatterType],
    ["date", date],
    ["status", kind === "adr" ? status.toLowerCase() : null],
    ["tags", tags],
  ]);

  switch (kind) {
    case "journal":
    case "adr":
    case "investigation":
    case "aiExperiment":
      return `${frontmatter}# ${title}\n\n${renderSections(sections, "##")}\n`;
    case "monthlyReview":
      return `${frontmatter}# Revisión mensual\n\n${renderSections(sections, "##")}\n`;
    case "knowledge":
      return `${frontmatter}# ${title}\n\n${sections.map((section) => section.body).join("\n\n")}\n`;
    case "leadership":
      return `## ${date} - ${title}\n\n${renderSections(sections, "###")}\n`;
    case "contribution":
    case "achievement":
      return `## ${date} - ${title}\n\n${sections
        .map((section) => `- **${section.heading}:** ${indentContinuation(section.body)}`)
        .join("\n")}\n`;
  }
}

function relativePathFor(
  kind: DocumentKind,
  date: string,
  slug: string,
  topic: string,
  adrNumber: number,
): string {
  const [year, month] = date.split("-");
  switch (kind) {
    case "journal":
      return `journal/${year}/${month}/${date}-${slug}.md`;
    case "monthlyReview":
      return `journal/${year}/${month}/${date}-monthly-review.md`;
    case "adr":
      return `engineering-practice/adr/${String(adrNumber).padStart(4, "0")}-${slug}.md`;
    case "investigation":
      return `engineering-practice/investigations/${date}-${slug}.md`;
    case "aiExperiment":
      return `engineering-practice/ai-experiments/${date}-${slug}.md`;
    case "knowledge":
      return `technical-knowledge/${topic}/${slug}.md`;
    case "contribution":
    case "leadership":
    case "achievement":
      return APPEND_TARGETS[kind]!;
  }
}

export function planRecord(draft: RecordDraft, snapshot: WorkspaceSnapshot): RecordPlan {
  const errors: string[] = [];
  const files: PlannedFile[] = [];
  const dateIsValid = isValidDate(draft.date);

  if (!dateIsValid) errors.push("La fecha no es válida.");
  if (draft.documents.length === 0) errors.push("Añade al menos un documento.");
  if (draft.documents.length > LIMITS.documents) {
    errors.push(`Un registro admite como máximo ${LIMITS.documents} documentos.`);
  }

  const createdPaths = new Set<string>();
  const kindCounts = new Map<DocumentKind, number>();
  let adrOffset = 0;

  for (const document of draft.documents) {
    const meta = KIND_META[document.kind];
    const position = (kindCounts.get(document.kind) ?? 0) + 1;
    kindCounts.set(document.kind, position);
    const name = `${meta.label} ${position}`;
    const documentErrors: string[] = [];
    const title = normalizeTitle(document.title);
    const adrNumber = document.kind === "adr" ? snapshot.nextAdrNumber + adrOffset++ : 0;

    if (meta.singleton && position > 1) documentErrors.push(`${name}: solo se permite uno por registro.`);

    let slug = "";
    if (meta.requiresTitle) {
      if (!title) {
        documentErrors.push(`${name}: añade un título.`);
      } else if (title.length > LIMITS.title) {
        documentErrors.push(`${name}: el título supera ${LIMITS.title} caracteres.`);
      } else {
        slug = slugify(title);
        if (!slug) documentErrors.push(`${name}: el título debe contener letras o números.`);
      }
    }

    if (document.kind === "adr") {
      if (!ADR_STATUSES.includes(document.status)) documentErrors.push(`${name}: estado no válido.`);
      if (adrNumber > 9999) documentErrors.push(`${name}: se ha superado el ADR 9999.`);
    }
    const tags = meta.frontmatterType ? parseTags(document.tags) : [];
    if (document.tags.length > LIMITS.tagsInput || tags.length > LIMITS.tags) {
      documentErrors.push(`${name}: usa como máximo ${LIMITS.tags} etiquetas.`);
    }
    if (document.kind === "knowledge" && !snapshot.topics.includes(document.topic)) {
      documentErrors.push(`${name}: elige un tema de technical-knowledge.`);
    }

    const sections = snapshot.sections[document.kind]
      .map((section) => ({
        heading: section.heading,
        body: normalizeBody(document.sections[section.heading] ?? ""),
      }))
      .filter((section) => section.body);

    if (sections.length === 0) documentErrors.push(`${name}: completa al menos una sección.`);
    if (sections.some((section) => section.body.length > LIMITS.section)) {
      documentErrors.push(`${name}: una sección supera ${LIMITS.section} caracteres.`);
    }

    if (!dateIsValid || documentErrors.length > 0) {
      errors.push(...documentErrors);
      continue;
    }

    const relativePath = relativePathFor(document.kind, draft.date, slug, document.topic, adrNumber);
    const mode: WriteMode = APPEND_TARGETS[document.kind] ? "append" : "create";

    if (mode === "create") {
      if (createdPaths.has(relativePath)) {
        errors.push(`${name}: otro documento del registro ya usa la ruta ${relativePath}.`);
        continue;
      }
      createdPaths.add(relativePath);
    }

    files.push({
      documentId: document.id,
      kind: document.kind,
      relativePath,
      mode,
      content: renderDocument(document.kind, title, draft.date, document.status, tags, sections),
    });
  }

  return { files, errors };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSaveRecordInput(input: unknown): SaveRecordInput | null {
  if (!isRecord(input) || typeof input.date !== "string" || !Array.isArray(input.documents)) return null;
  if (input.documents.length > LIMITS.documents) return null;

  const documents: DocumentDraft[] = [];
  for (const candidate of input.documents) {
    if (
      !isRecord(candidate) ||
      typeof candidate.id !== "string" ||
      typeof candidate.title !== "string" ||
      typeof candidate.status !== "string" ||
      typeof candidate.topic !== "string" ||
      (candidate.tags !== undefined && typeof candidate.tags !== "string") ||
      !DOCUMENT_KINDS.includes(candidate.kind as DocumentKind) ||
      !ADR_STATUSES.includes(candidate.status as AdrStatus) ||
      !isRecord(candidate.sections)
    ) {
      return null;
    }

    const sections: Record<string, string> = {};
    for (const [heading, body] of Object.entries(candidate.sections)) {
      if (typeof body !== "string") return null;
      sections[heading] = body;
    }

    documents.push({
      id: candidate.id,
      kind: candidate.kind as DocumentKind,
      title: candidate.title,
      status: candidate.status as AdrStatus,
      topic: candidate.topic,
      tags: typeof candidate.tags === "string" ? candidate.tags : "",
      sections,
    });
  }

  return { date: input.date, documents, privacyConfirmed: input.privacyConfirmed === true };
}
