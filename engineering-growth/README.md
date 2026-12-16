# Engineering Growth

A personal knowledge base for growing as a Senior Frontend Developer and developing the judgment, autonomy, architectural thinking, and collaboration skills needed for Tech Lead responsibilities.

Use it to learn from real problems, explain technical reasoning, record significant decisions, and collect verifiable evidence of professional growth. This is personal documentation, not an official source of project or company decisions.

## Structure

```text
engineering-growth/
|-- README.md
|-- journal/
|   `-- 2026/
|       `-- 05/
|-- technical-knowledge/
|   |-- angular/
|   |-- typescript/
|   |-- frontend-architecture/
|   |-- software-design/
|   `-- testing/
|-- engineering-practice/
|   |-- adr/
|   |-- investigations/
|   `-- ai-experiments/
|-- career-development/
|   |-- technical-contributions.md
|   |-- leadership-reflections.md
|   `-- achievements.md
`-- templates/
    |-- journal-entry.md
    |-- adr.md
    |-- technical-investigation.md
    |-- ai-experiment.md
    |-- leadership-reflection.md
    `-- monthly-review.md
```

| Location | What belongs here |
| --- | --- |
| [journal/](journal/) | Dated experiences, problems, observations, lessons, and follow-up actions. Organize entries by the year and month of the experience. Monthly reviews also belong here. |
| [technical-knowledge/](technical-knowledge/) | Durable explanations of concepts: how they work, when they apply, their limitations, and what supports your understanding. Write in your own words; links alone are not a knowledge note. |
| [engineering-practice/adr/](engineering-practice/adr/) | Significant technical decisions with context, alternatives, rationale, and consequences. Personal records do not replace official project ADRs or imply team approval. |
| [engineering-practice/investigations/](engineering-practice/investigations/) | Evidence-led analysis of a technical problem, alternatives explored, and a conclusion or proposed solution. |
| [engineering-practice/ai-experiments/](engineering-practice/ai-experiments/) | Real experiments with AI tools, agents, MCP, and development automation: configuration, observations, verification, and limitations. |
| [career-development/](career-development/) | Concrete evidence of technical contribution, collaboration, leadership development, and achieved outcomes. Separate your contribution from shared results. |
| [templates/](templates/) | Reusable starting points, not completed records. Copy only the template needed for an actual experience or investigation. |

Knowledge topics are [Angular](technical-knowledge/angular/), [TypeScript](technical-knowledge/typescript/), [frontend architecture](technical-knowledge/frontend-architecture/), [software design](technical-knowledge/software-design/), and [testing](technical-knowledge/testing/).

The career files contain guidance, not invented contributions or achievements:

- [Technical contributions](career-development/technical-contributions.md): meaningful technical work, reasoning, and evidence of impact.
- [Leadership reflections](career-development/leadership-reflections.md): reflections on responsibility, decisions, collaboration, and enabling others.
- [Achievements](career-development/achievements.md): substantiated outcomes and the capabilities they demonstrate.

## Choose the right document

- **Technical journal:** What happened, what did I observe, and what did I learn? It is chronological and tied to an experience.
- **ADR:** Which significant technical choice was made, why, and with what consequences? It records a decision, not a task log.
- **Investigation:** What is the problem, what evidence did I find, and which options address it? It can conclude that more evidence is needed without making a decision.
- **Knowledge note:** How does a concept work, when should I use it, and where does it break down? It is topic-oriented and can evolve as understanding improves.

One experience may produce more than one document, but only when each serves a different purpose. Link related notes rather than repeating the same account. An investigation can inform an ADR; a journal entry can point to a lasting knowledge note.

Reserve ADRs for choices with meaningful architectural, cross-cutting, or long-term consequences, especially when reversal is costly or credible alternatives exist. Routine bug fixes, daily tasks, and straightforward implementation details do not need an ADR.

## Templates

| Template | When and where to use it |
| --- | --- |
| [Journal entry](templates/journal-entry.md) | After an experience with a useful lesson or unresolved question. Save under the relevant year and month in `journal`. |
| [ADR](templates/adr.md) | For a significant technical decision. Save in `engineering-practice/adr`; distinguish proposed decisions from accepted ones. |
| [Technical investigation](templates/technical-investigation.md) | When a problem needs evidence, diagnosis, or comparison of alternatives. Save in `engineering-practice/investigations`. |
| [AI experiment](templates/ai-experiment.md) | For a real, bounded trial of an AI-assisted workflow. Save in `engineering-practice/ai-experiments`. |
| [Leadership reflection](templates/leadership-reflection.md) | After a situation involving responsibility, influence, or collaboration. Append the completed reflection to `career-development/leadership-reflections.md` under a dated heading. |
| [Monthly review](templates/monthly-review.md) | At the end of a month with material to review. Save in that month's journal directory and link to supporting notes. |

For a knowledge note, use a descriptive title and a short explanation of the concept, its use cases, limitations, and supporting references. There is no additional template or required checklist.

## Naming and dates

Use professional English, lowercase descriptive slugs, and hyphens between words.

- Chronological files: `YYYY-MM-DD-descriptive-title.md`.
- Journal location: `journal/YYYY/MM/`, with a two-digit month.
- ADR files: `NNNN-descriptive-title.md`, using sequential four-digit identifiers starting at `0001`. Do not reuse identifiers.
- Knowledge notes: stable concept names such as `type-narrowing.md`; no date is required in the name.

## Metadata

Every file that holds a single document starts with YAML frontmatter. It is the source of truth for metadata; the app and any future tooling read it instead of parsing names or headings.

```yaml
---
type: adr # journal | monthly-review | adr | investigation | ai-experiment | knowledge
date: 2026-05-11
status: accepted # ADRs only: proposed | accepted | rejected | superseded
tags: [angular, performance]
---
```

- `type` and `date` are required; `tags` are optional, lowercase, and hyphenated.
- Entries appended to `career-development` files use a `## YYYY-MM-DD - Title` heading instead of frontmatter.
- Files without frontmatter still work: the date falls back to the file name, or to the file creation date for ADRs and knowledge notes.

Naming illustrations only; these files are not included:

```text
journal/2026/05/2026-05-11-onboarding-and-architecture.md
journal/2026/05/2026-05-31-monthly-review.md
engineering-practice/adr/0001-use-shared-component-library.md
engineering-practice/investigations/2026-05-11-rendering-performance.md
engineering-practice/ai-experiments/2026-05-11-agent-assisted-testing.md
technical-knowledge/typescript/type-narrowing.md
```

Create year/month directories only when saving real notes; do not pre-create future entries or monthly reviews. Git does not track empty directories, so the app creates any missing folder when it saves a record.

## Weekly capture app

The Next.js app in [impactlog-app](../impactlog-app/README.md) offers a dashboard of these records and a "Nuevo registro" form. The form asks only for a type, date, title, Markdown description, and optional tags, and saves the record to the folders and naming conventions described here (knowledge notes from the app go directly under `technical-knowledge/`). The templates remain a guide for writing a fuller description or for creating files by hand; the app does not read them. Using the app is optional; files can always be created by hand.

## Keep it useful, not bureaucratic

1. Write when there is a meaningful lesson, decision, investigation, or piece of evidence, not for every task.
2. Prefer a few clear paragraphs or bullets over exhaustive reporting. Remove template prompts when completing a note; omit irrelevant sections and mark genuine unknowns explicitly.
3. Distinguish observations, interpretations, proposals, and verified outcomes. Record metrics only when actually measured; qualitative evidence is valid when described honestly.
4. Use relative Markdown links to connect related records. References should support your reasoning, not replace it.
5. Revisit follow-up actions and knowledge notes when new evidence appears. A monthly review should identify a few practical priorities, not duplicate the diary.
6. Preserve decision history. If a significant decision changes, create a new ADR, link it to the previous one, and mark the previous record as superseded.

Directories without notes intentionally remain empty. Do not add placeholder files, categories, tools, or processes merely to make the structure look complete.

## Privacy and professional boundaries

Document workplace experiences in generalized, anonymized terms. Do not include confidential information, private code, customer data, credentials, internal links, or internal DEKRA details. Avoid combinations of details that could identify a customer, colleague, or internal project.

Use public references and sanitized descriptions of evidence. If evidence cannot be recorded safely, describe the general lesson without copying or linking the sensitive material. For AI experiments, use only non-sensitive inputs and never record secrets in tool configuration.

Personal reflections are not official project documentation, company policy, team approvals, or performance claims on behalf of others. Check each note for sensitive information before saving or sharing it.
