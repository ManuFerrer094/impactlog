---
type: adr
date: 2026-12-15
status: accepted
tags: [architecture, storage]
---

# Usar archivos Markdown como almacenamiento

## Context and problem

This knowledge base records journal entries, decisions, investigations, knowledge notes, and career evidence. A small local Next.js app (`impactlog-app`) captures weekly records and shows a dashboard. The app needs somewhere to store records.

The project is personal and single-user, and is maintained in spare time. It must avoid infrastructure that needs hosting, accounts, or ongoing maintenance. Records must stay readable for years, even if the app is abandoned, and must not leave the machine unless the owner decides to push them.

## Decision drivers

- No backend, database, or hosting to operate.
- Records remain readable and editable without the app.
- Full change history and simple backup.
- Privacy: content stays local or in a private repository.
- A path to grow (search, sync, publishing) without rewriting the records.

## Considered alternatives

- **Markdown files with YAML frontmatter in a git repository.** Human-readable, versioned, and tool-agnostic. Queries require reading files.
- **SQLite file.** Supports real queries and is still local, but content is opaque without tooling, and diffs and reviews in git are impractical.
- **Hosted database or backend-as-a-service (Supabase, Firebase).** Supports sync and multiple devices, but adds accounts, network dependency, costs, and moves personal data to a third party.
- **Note-taking SaaS (Notion or similar).** Rich editing, but locks data into a proprietary format and cannot be extended with custom metrics.
- **Custom backend with an API.** Maximum flexibility, but disproportionate effort for a single user.

## Decision

Store every record as a Markdown file in `engineering-growth`, versioned with git. Each file that represents one document starts with YAML frontmatter (`type`, `date`, optional `status` and `tags`), which is the source of truth for metadata. Career evidence is appended to the existing files under `## YYYY-MM-DD - Title` headings.

The app accesses files only through a storage module (`lib/workspace.ts`). Record generation (`lib/records.ts`) and metrics (`lib/metrics.ts`) are independent of storage.

## Consequences and trade-offs

- **Positive:** no infrastructure, no running costs, and no lock-in. Git provides history, backup, and sync through a private remote.
- **Positive:** records can be edited in any editor; the app is optional.
- **Negative:** the dashboard reads every file on each load. This is acceptable at personal scale, but would need an index if the base grows to thousands of documents.
- **Negative:** metadata quality depends on discipline. Files without frontmatter fall back to filename and heading conventions.
- **Negative:** appended career entries cannot carry frontmatter, so they have no tags.
- **Follow-up:** if multi-device editing or multiple users are ever needed, replace the storage module (for example with the GitHub API) and keep the Markdown format.

## References

- [Engineering Growth README](../../engineering-growth/README.md)
- [impactlog-app README](../../impactlog-app/README.md)
