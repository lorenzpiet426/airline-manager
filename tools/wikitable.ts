// Reads a MediaWiki table ({| … |}) into rows of cells, with colspan and rowspan filled in.

const strip = (s: string) =>
  s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '');

/** "style=… | text" → ["style=…", "text"]: the attributes before a single top-level "|". */
function attributes(cell: string): [string, string] {
  let depth = 0;
  for (let i = 0; i < cell.length; i++) {
    const two = cell.slice(i, i + 2);
    if (two === '[[' || two === '{{') depth++, i++;
    else if (two === ']]' || two === '}}') depth--, i++;
    else if (cell[i] === '|' && depth === 0) return [cell.slice(0, i), cell.slice(i + 1)];
  }
  return ['', cell];
}

/** Splits a line at "||" (or "!!" on header lines) outside links and templates. */
function splitLine(line: string, header: boolean): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < line.length; i++) {
    const two = line.slice(i, i + 2);
    if (two === '[[' || two === '{{') { depth++; cur += two; i++; continue; }
    if (two === ']]' || two === '}}') { depth--; cur += two; i++; continue; }
    if (depth === 0 && (two === '||' || (header && two === '!!'))) { out.push(cur); cur = ''; i++; continue; }
    cur += line[i];
  }
  out.push(cur);
  return out;
}

export interface WikiTable {
  caption: string;
  rows: { header: boolean; cells: string[] }[];
}

export function readTable(source: string): WikiTable {
  const lines = strip(source).split('\n');
  let caption = '';
  const raw: { header: boolean; text: string }[][] = [[]];
  let depth = 0;
  for (const [i, full] of lines.entries()) {
    const line = full.trim();
    if (line.startsWith('{|') && i > 0) depth++;
    if (depth > 0) {
      if (line.startsWith('|}')) depth--;
      continue; // a table inside a cell
    }
    if (line.startsWith('{|') || line.startsWith('|}')) continue;
    if (line.startsWith('|+')) caption = attributes(line.slice(2))[1].trim() || line.slice(2).trim();
    else if (line.startsWith('|-')) raw.push([]);
    else if (line.startsWith('!') || line.startsWith('|')) {
      const header = line.startsWith('!');
      for (const text of splitLine(line.slice(1), header)) raw.at(-1)!.push({ header, text });
    } else if (raw.at(-1)!.length) raw.at(-1)!.at(-1)!.text += `\n${line}`;
  }
  const rows: WikiTable['rows'] = [];
  const open: { left: number; text: string }[] = [];
  for (const cells of raw) {
    if (!cells.length) continue;
    const row: string[] = [];
    const fill = () => {
      while (open[row.length]?.left) {
        const o = open[row.length]!;
        o.left--;
        row.push(o.text);
      }
    };
    for (const c of cells) {
      fill();
      const [attr, text] = attributes(c.text);
      const span = Number(attr.match(/colspan\s*=\s*"?(\d+)/i)?.[1] ?? 1);
      const down = Number(attr.match(/rowspan\s*=\s*"?(\d+)/i)?.[1] ?? 1);
      for (let k = 0; k < Math.min(span, 20); k++) {
        if (down > 1) open[row.length] = { left: down - 1, text: text.trim() };
        row.push(text.trim());
      }
    }
    fill();
    rows.push({ header: cells.every((c) => c.header), cells: row });
  }
  return { caption, rows };
}
