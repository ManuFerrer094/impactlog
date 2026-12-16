import type { ReactNode } from "react";
import { parseFrontmatter } from "./records";

// Small CommonMark/GFM subset renderer. It builds React elements (never raw HTML), so record content cannot inject markup or scripts.

type Align = "left" | "center" | "right" | null;

type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; text: string }
  | { type: "code"; code: string }
  | { type: "quote"; children: Block[] }
  | { type: "list"; ordered: boolean; start: number; items: Block[][] }
  | { type: "table"; header: string[]; align: Align[]; rows: string[][] }
  | { type: "hr" };

const LIST_ITEM = /^( *)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}>/;
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function startsBlock(line: string): boolean {
  return HEADING.test(line) || FENCE.test(line) || RULE.test(line) || QUOTE.test(line) || LIST_ITEM.test(line);
}

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim());
}

function parseList(lines: string[], start: number): [Block, number] {
  const first = LIST_ITEM.exec(lines[start])!;
  const indent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const items: Block[][] = [];
  let i = start;

  while (i < lines.length) {
    if (!lines[i].trim()) {
      let next = i;
      while (next < lines.length && !lines[next].trim()) next += 1;
      const sibling = next < lines.length ? LIST_ITEM.exec(lines[next]) : null;
      if (!sibling || sibling[1].length !== indent) break;
      i = next;
    }
    const match = LIST_ITEM.exec(lines[i]);
    if (!match || match[1].length !== indent || /\d/.test(match[2]) !== ordered) break;

    const contentIndent = indent + match[2].length + 1;
    const body = [match[3]];
    i += 1;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        let next = i;
        while (next < lines.length && !lines[next].trim()) next += 1;
        if (next >= lines.length || indentOf(lines[next]) <= indent) break;
        body.push(...lines.slice(i, next).map(() => ""));
        i = next;
      } else if (indentOf(line) > indent) {
        body.push(line.slice(Math.min(indentOf(line), contentIndent)));
        i += 1;
      } else if (!startsBlock(line)) {
        body.push(line.trim());
        i += 1;
      } else {
        break;
      }
    }
    items.push(parseBlocks(body.join("\n")));
  }

  return [{ type: "list", ordered, start: ordered ? Number.parseInt(first[2], 10) : 1, items }, i];
}

export function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trimStart().startsWith(fence[1])) body.push(lines[i++]);
      i += 1;
      blocks.push({ type: "code", code: body.join("\n") });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
      i += 1;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) body.push(lines[i++].replace(/^ {0,3}> ?/, ""));
      blocks.push({ type: "quote", children: parseBlocks(body.join("\n")) });
      continue;
    }

    if (LIST_ITEM.test(line)) {
      const [list, next] = parseList(lines, i);
      blocks.push(list);
      i = next;
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && TABLE_DELIMITER.test(lines[i + 1])) {
      const header = splitRow(line);
      const align = splitRow(lines[i + 1]).map((cell): Align =>
        cell.startsWith(":") && cell.endsWith(":") ? "center" : cell.endsWith(":") ? "right" : cell.startsWith(":") ? "left" : null,
      );
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) rows.push(splitRow(lines[i++]));
      blocks.push({ type: "table", header, align, rows });
      continue;
    }

    const body = [line.trim()];
    i += 1;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) body.push(lines[i++].trim());
    blocks.push({ type: "paragraph", text: body.join("\n") });
  }

  return blocks;
}

const INLINE = new RegExp(
  [
    /\\([\\`*_{}[\]()#+\-.!|~>])/.source,
    /(`+)([\s\S]+?)\2(?!`)/.source,
    /\*\*([^\s*](?:[\s\S]*?[^\s])?)\*\*/.source,
    /__([^\s_](?:[\s\S]*?[^\s])?)__/.source,
    /~~([^\s~](?:[\s\S]*?[^\s])?)~~/.source,
    /\*([^\s*](?:[\s\S]*?[^\s*])?)\*/.source,
    /(?<![\p{L}\p{N}_])_([^\s_](?:[\s\S]*?[^\s_])?)_(?![\p{L}\p{N}_])/u.source,
    /!?\[([^\]\n]+)\]\(\s*<?((?:[^()\s<>]|\([^()\s]*\))+)>?(?:\s+"[^"]*")?\s*\)/.source,
    /\b(https?:\/\/[^\s<>()]+[^\s<>().,;:!?"'])/.source,
  ].join("|"),
  "gu",
);

function safeHref(url: string): string | null {
  const scheme = /^\s*([a-z][a-z0-9+.-]*):/i.exec(url)?.[1].toLowerCase();
  return !scheme || scheme === "http" || scheme === "https" || scheme === "mailto" ? url : null;
}

function withBreaks(text: string, key: string): ReactNode[] {
  return text.split("\n").flatMap((part, index) => (index === 0 ? [part] : [<br key={`${key}-br${index}`} />, part]));
}

function renderInline(text: string, key = "i"): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let count = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index;
    if (index > last) nodes.push(...withBreaks(text.slice(last, index), `${key}-t${count}`));
    const id = `${key}-${count++}`;
    const [, escaped, , code, bold, boldAlt, strike, italic, italicAlt, label, href, autolink] = match;
    if (escaped !== undefined) nodes.push(escaped);
    else if (code !== undefined) nodes.push(<code key={id}>{code.trim() || code}</code>);
    else if (bold !== undefined || boldAlt !== undefined) nodes.push(<strong key={id}>{renderInline(bold ?? boldAlt, id)}</strong>);
    else if (strike !== undefined) nodes.push(<del key={id}>{renderInline(strike, id)}</del>);
    else if (italic !== undefined || italicAlt !== undefined) nodes.push(<em key={id}>{renderInline(italic ?? italicAlt, id)}</em>);
    else if (label !== undefined) {
      const safe = safeHref(href);
      nodes.push(safe
        ? <a key={id} href={safe} target="_blank" rel="noreferrer">{renderInline(label, id)}</a>
        : <span key={id}>{renderInline(label, id)}</span>);
    } else if (autolink !== undefined) {
      nodes.push(<a key={id} href={autolink} target="_blank" rel="noreferrer">{autolink}</a>);
    }
    last = index + match[0].length;
  }
  if (last < text.length) nodes.push(...withBreaks(text.slice(last), `${key}-t${count}`));
  return nodes;
}

function renderBlocks(blocks: Block[], key = "b"): ReactNode[] {
  return blocks.map((block, index) => {
    const id = `${key}-${index}`;
    switch (block.type) {
      case "heading": {
        const Tag = `h${Math.max(block.level, 2)}` as "h2";
        return <Tag key={id}>{renderInline(block.text, id)}</Tag>;
      }
      case "paragraph":
        return <p key={id}>{renderInline(block.text, id)}</p>;
      case "code":
        return <pre key={id}><code>{block.code}</code></pre>;
      case "quote":
        return <blockquote key={id}>{renderBlocks(block.children, id)}</blockquote>;
      case "hr":
        return <hr key={id} />;
      case "list": {
        const items = block.items.map((item, itemIndex) => {
          const itemId = `${id}-${itemIndex}`;
          const [first, ...rest] = item;
          // Tight list items render their first paragraph inline, as GitHub does.
          return first?.type === "paragraph"
            ? <li key={itemId}>{renderInline(first.text, itemId)}{renderBlocks(rest, itemId)}</li>
            : <li key={itemId}>{renderBlocks(item, itemId)}</li>;
        });
        return block.ordered
          ? <ol key={id} start={block.start === 1 ? undefined : block.start}>{items}</ol>
          : <ul key={id}>{items}</ul>;
      }
      case "table":
        return (
          <div key={id} className="table-wrapper">
            <table>
              <thead>
                <tr>{block.header.map((cell, cellIndex) => <th key={cellIndex} style={{ textAlign: block.align[cellIndex] ?? undefined }}>{renderInline(cell, `${id}-h${cellIndex}`)}</th>)}</tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>{block.header.map((_, cellIndex) => <td key={cellIndex} style={{ textAlign: block.align[cellIndex] ?? undefined }}>{renderInline(row[cellIndex] ?? "", `${id}-${rowIndex}-${cellIndex}`)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        );
    }
  });
}

export function Markdown({ source }: { source: string }) {
  return <div className="markdown-body">{renderBlocks(parseBlocks(source))}</div>;
}

const CAREER_TITLE = /^## \d{4}-\d{2}-\d{2} - .+(?:\n|$)/;
const DOCUMENT_TITLE = /^# .+(?:\n|$)/;

/** Splits a stored record into metadata and the body to display; the title heading is dropped because pages render it separately. */
export function readableDocument(markdown: string) {
  const { data, body } = parseFrontmatter(markdown.replace(/\r\n?/g, "\n"));
  const date = typeof data.date === "string" ? data.date : /^## (\d{4}-\d{2}-\d{2}) - /.exec(body)?.[1] ?? null;
  const tags = Array.isArray(data.tags) ? data.tags : typeof data.tags === "string" && data.tags ? [data.tags] : [];
  const status = typeof data.status === "string" ? data.status.toLowerCase() : null;
  const text = body.trimStart().replace(CAREER_TITLE, "").replace(DOCUMENT_TITLE, "");
  return { date, tags, status, text };
}
