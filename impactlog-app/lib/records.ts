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

export type AdrStatus = "proposed" | "accepted" | "rejected" | "superseded";

/** Labels for the `status` of ADRs written before the simplified form, which no longer asks for it. */
export const ADR_STATUS_LABELS: Record<AdrStatus, string> = {
  proposed: "Propuesto",
  accepted: "Aceptado",
  rejected: "Rechazado",
  superseded: "Sustituido",
};

export interface WorkspaceSnapshot {
  today: string;
  nextAdrNumber: number;
}

export interface RecordDraft {
  date: string;
  kind: DocumentKind;
  title: string;
  description: string;
  tags: string;
}

export type WriteMode = "create" | "append";

export interface PlannedFile {
  kind: DocumentKind;
  relativePath: string;
  mode: WriteMode;
  content: string;
}

export interface RecordPlan {
  file: PlannedFile | null;
  errors: string[];
}

export const LIMITS = { title: 120, description: 20_000, tags: 10, tagsInput: 300 } as const;

interface KindMeta {
  label: string;
  hint: string;
  /** Value of the `type` frontmatter field; null for entries appended to career files. */
  frontmatterType: string | null;
}

export const KIND_META: Record<DocumentKind, KindMeta> = {
  journal: {
    label: "Entrada de diario",
    hint: "Algo que ha pasado esta semana y lo que has aprendido.",
    frontmatterType: "journal",
  },
  monthlyReview: {
    label: "Revisión mensual",
    hint: "Balance del mes: avances, bloqueos y próximos pasos.",
    frontmatterType: "monthly-review",
  },
  adr: {
    label: "ADR",
    hint: "Una decisión técnica, las alternativas y por qué elegiste esa.",
    frontmatterType: "adr",
  },
  investigation: {
    label: "Investigación técnica",
    hint: "Un problema que investigaste, cómo lo hiciste y qué concluiste.",
    frontmatterType: "investigation",
  },
  aiExperiment: {
    label: "Experimento con IA",
    hint: "Qué probaste con IA, cómo fue y si merece la pena repetirlo.",
    frontmatterType: "ai-experiment",
  },
  knowledge: {
    label: "Nota de conocimiento",
    hint: "Un concepto o técnica explicado con tus palabras.",
    frontmatterType: "knowledge",
  },
  contribution: {
    label: "Contribución técnica",
    hint: "Algo que construiste o mejoraste y su efecto.",
    frontmatterType: null,
  },
  leadership: {
    label: "Reflexión de liderazgo",
    hint: "Una situación de responsabilidad, influencia o colaboración.",
    frontmatterType: null,
  },
  achievement: {
    label: "Logro",
    hint: "Un resultado real, tu contribución y cómo se comprobó.",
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

// Career files separate entries with `## ` headings, so top-level headings inside an entry are demoted.
function demoteHeadings(body: string): string {
  return body.replace(/^#{1,2}(?=\s)/gm, "###");
}

function renderDocument(kind: DocumentKind, title: string, date: string, tags: string[], description: string): string {
  if (!KIND_META[kind].frontmatterType) return `## ${date} - ${title}\n\n${demoteHeadings(description)}\n`;
  const frontmatter = renderFrontmatter([
    ["type", KIND_META[kind].frontmatterType],
    ["date", date],
    ["tags", tags],
  ]);
  return `${frontmatter}# ${title}\n\n${description}\n`;
}

function relativePathFor(kind: DocumentKind, date: string, slug: string, adrNumber: number): string {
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
      return `technical-knowledge/${slug}.md`;
    case "contribution":
    case "leadership":
    case "achievement":
      return APPEND_TARGETS[kind]!;
  }
}

export function planRecord(draft: RecordDraft, snapshot: WorkspaceSnapshot): RecordPlan {
  const errors: string[] = [];
  const title = normalizeTitle(draft.title);
  const description = normalizeBody(draft.description);
  const meta = KIND_META[draft.kind];
  const tags = meta.frontmatterType ? parseTags(draft.tags) : [];
  let slug = "";

  if (!isValidDate(draft.date)) errors.push("La fecha no es válida.");
  if (!title) {
    errors.push("Añade un título.");
  } else if (title.length > LIMITS.title) {
    errors.push(`El título supera ${LIMITS.title} caracteres.`);
  } else {
    slug = slugify(title);
    if (!slug) errors.push("El título debe contener letras o números.");
  }
  if (!description) errors.push("Añade una descripción.");
  if (description.length > LIMITS.description) errors.push(`La descripción supera ${LIMITS.description} caracteres.`);
  if (draft.tags.length > LIMITS.tagsInput || tags.length > LIMITS.tags) {
    errors.push(`Usa como máximo ${LIMITS.tags} etiquetas.`);
  }
  if (draft.kind === "adr" && snapshot.nextAdrNumber > 9999) errors.push("Se ha superado el ADR 9999.");

  if (errors.length > 0) return { file: null, errors };
  return {
    file: {
      kind: draft.kind,
      relativePath: relativePathFor(draft.kind, draft.date, slug, snapshot.nextAdrNumber),
      mode: APPEND_TARGETS[draft.kind] ? "append" : "create",
      content: renderDocument(draft.kind, title, draft.date, tags, description),
    },
    errors,
  };
}
