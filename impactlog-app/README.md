# impactlog-app

Local weekly capture interface for the [engineering-growth](../engineering-growth/README.md) knowledge base. It has no database: each record is written as Markdown into `engineering-growth`.

## Usage

```powershell
cd impactlog-app
npm run dev
```

Open http://127.0.0.1:3000. The home page is a dashboard built from the Markdown files:

- **KPIs:** total records, records this month, weekly streak, active weeks this year, and days since the last record.
- **Activity:** records per week over the last 26 weeks.
- **Distribution:** records by type, ADRs by status, knowledge notes by topic, and the most used tags.
- **Records:** every record grouped by month, filterable by type or tag. Open one to read its Markdown or jump to it in VS Code.

Dates, ADR status, and tags come from each file's YAML frontmatter (see [Metadata](../engineering-growth/README.md#metadata)). Career entries use their `## YYYY-MM-DD - Title` heading. Older files without frontmatter fall back to the file name or, for ADRs and knowledge notes, the file creation date.

Select **Nuevo registro** and add only the documents that are worth recording this week. Review the preview, confirm the privacy check, and save.

For a faster startup without the development overlay, run `npm run build` once and then `npm start`.

## Where each document goes

| Document | Destination |
| --- | --- |
| Journal entry | `journal/YYYY/MM/YYYY-MM-DD-title.md` |
| Monthly review | `journal/YYYY/MM/YYYY-MM-DD-monthly-review.md` |
| ADR | `engineering-practice/adr/NNNN-title.md` (next free number) |
| Technical investigation | `engineering-practice/investigations/YYYY-MM-DD-title.md` |
| AI experiment | `engineering-practice/ai-experiments/YYYY-MM-DD-title.md` |
| Knowledge note | `technical-knowledge/<topic>/title.md` |
| Technical contribution, leadership reflection, achievement | Appended under a dated heading in the matching `career-development` file |

Form fields come from the headings in `engineering-growth/templates` and the **Record format** lists in the career files, so edit those files to change the form. Empty sections are omitted from the saved Markdown.

## Safety

- Both scripts bind to `127.0.0.1`, and saving is rejected from any other host. Do not deploy this app.
- Existing files are never overwritten. If any file in a record cannot be written, the whole record is rolled back.
- The knowledge base is expected at `../engineering-growth`. Set `ENGINEERING_GROWTH_DIR` to use another location.
