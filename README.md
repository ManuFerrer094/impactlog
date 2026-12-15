# impactlog

Personal engineering growth log: a Markdown knowledge base plus a small local app to capture weekly records and review progress.

| Folder | Contents |
| --- | --- |
| [engineering-growth](engineering-growth/README.md) | The knowledge base: journal, technical knowledge, ADRs, investigations, AI experiments, career evidence, and templates. Plain Markdown with YAML frontmatter. |
| [impactlog-app](impactlog-app/README.md) | Local Next.js app with a dashboard and a weekly "Nuevo registro" form. No database or backend; it reads and writes the Markdown files. |

## Quick start

```powershell
cd impactlog-app
npm install
npm run dev
```

Open http://127.0.0.1:3000.

The storage decision is documented in [ADR 0001](engineering-growth/engineering-practice/adr/0001-use-markdown-files-as-storage.md).

Personal documentation only: it contains no confidential, client, or internal company information.
