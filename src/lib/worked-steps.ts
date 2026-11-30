/**
 * Worked solutions are written by the question generator as numbered steps:
 *
 *   **Step 1: Use the formula**
 *   One sentence of explanation.
 *   $$formula$$
 *
 * parseWorkedSteps turns that into data, or returns null when the text is not in that format (older assessments, hand-written answers),
 * so the caller can fall back to showing it as plain content.
 */
export type WorkedStep = { n: number; title: string; description: string; formulas: string[] };

const STEP_HEAD = /^\*\*\s*Step\s+(\d+)\s*[:.\-–—]\s*(.+?)\s*\*\*\s*$/i;

export function parseWorkedSteps(text: string | null | undefined): WorkedStep[] | null {
  if (!text || !/\*\*\s*Step\s+\d+/i.test(text)) return null;
  const steps: WorkedStep[] = [];
  let cur: { n: number; title: string; lines: string[] } | null = null;
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const head = STEP_HEAD.exec(line.trim());
    if (head) { if (cur) steps.push(finish(cur)); cur = { n: Number(head[1]), title: head[2], lines: [] }; continue; }
    if (cur) cur.lines.push(line);
    else if (line.trim()) return null;   // text before the first step: not the step format
  }
  if (cur) steps.push(finish(cur));
  // Must be a clean 1..N sequence, otherwise show it as it came.
  return steps.length > 0 && steps.every((s, i) => s.n === i + 1) ? steps : null;
}

function finish(cur: { n: number; title: string; lines: string[] }): WorkedStep {
  const body = cur.lines.join('\n');
  const formulas: string[] = [];
  const rest = body.replace(/\$\$([\s\S]+?)\$\$/g, (_m, f: string) => { formulas.push(`$$${f.trim()}$$`); return '\n'; });
  return { n: cur.n, title: cur.title, description: rest.split('\n').map(l => l.trim()).filter(Boolean).join('\n'), formulas };
}
