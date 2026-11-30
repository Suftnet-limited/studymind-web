/**
 * Models sometimes write maths as bare LaTeX ("Ar = \frac{200}{100} = 2") without $...$. The renderer only typesets delimited maths,
 * so it would show the backslashes. This wraps each bare-LaTeX run in $...$ and leaves everything else (plain words, text that already
 * has delimiters, code blocks) unchanged. Pure; no network and no extra library: KaTeX is already part of the app.
 */
const COMMAND = /\\[a-zA-Z]+/;
const OPERATOR = /^[=+\-−×÷*/()<>≤≥±,.;:|[\]0-9%]+$/;   // numbers, brackets and operators join a maths run but never start one
const SINGLE = /^\d*[a-zA-Z]$/;                              // x, 3x

/** Split on spaces that are not inside {...}, so "\frac{a + b}{c}" stays one token. */
function tokens(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  for (const ch of line) {
    if (ch === '{') depth++;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    if (ch === ' ' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

const isMath = (t: string) => COMMAND.test(t) || (/\^/.test(t) && /[a-zA-Z0-9]/.test(t));
const joins = (t: string) => t === '' || OPERATOR.test(t) || SINGLE.test(t);

function wrapLine(line: string): string {
  if (!COMMAND.test(line) && !/\^/.test(line)) return line;
  const toks = tokens(line);
  const out: string[] = [];
  let i = 0;
  while (i < toks.length) {
    if (!isMath(toks[i])) { out.push(toks[i]); i++; continue; }
    // extend backwards over joiners already emitted (numbers, operators, single letters) that belong to the same expression
    let start = out.length;
    while (start > 0 && joins(out[start - 1]) && !out[start - 1].startsWith('$')) start--;
    let j = i;
    while (j < toks.length && (isMath(toks[j]) || joins(toks[j]))) j++;
    let end = j;
    while (end > i + 1 && !isMath(toks[end - 1]) && !/[=)\]0-9%]$/.test(toks[end - 1])) end--;
    // a short symbol straight before an '=' is part of the equation ("Ar = ...", "Mr = ...")
    if (start > 0 && /^[A-Za-z]{1,2}$/.test(out[start - 1]) && (toks[i - 0] ? [...out.slice(start), ...toks.slice(i, end)][0] === '=' : false)) start--;
    const lead = out.splice(start);
    let body = [...lead, ...toks.slice(i, end)].join(' ').trim();
    let tail = '';
    const m = body.match(/^(.*?)([.,;:]+)$/);
    if (m) { body = m[1]; tail = m[2]; }
    out.push(`$${body}$${tail}`);
    for (let k = end; k < j; k++) out.push(toks[k]);
    i = j;
  }
  return out.join(' ');
}

export function withMathDelimiters(text: string | null | undefined): string {
  if (!text) return text ?? '';
  if (/\$|\\\(|\\\[/.test(text)) return text;            // already delimited: trust the author
  if (!COMMAND.test(text) && !/\^/.test(text)) return text;
  let fenced = false;
  return text.split('\n').map(line => {
    if (line.trim().startsWith('```')) { fenced = !fenced; return line; }
    return fenced ? line : wrapLine(line);
  }).join('\n');
}
