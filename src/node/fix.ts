import type { File, Repair } from './robot';

export interface Change { line: number; before: string; after: string; repair: Repair }

/** Puts a text inside the same kind of quotes that were there. */
function quoted(text: string, quote: string): string {
  const safe = text.replace(/\\/g, '\\\\').replaceAll(quote, `\\${quote}`);
  return quote === '`' ? safe.replace(/\$\{/g, '\\${') : safe;
}

/** Changes the selectors in a script. Only whole texts are replaced, never part of another one. */
export function fixScript(source: string, repairs: Repair[]): { source: string; changes: Change[]; missing: Repair[] } {
  const changes: Change[] = [];
  const missing: Repair[] = [];
  const lines = source.split('\n');
  for (const repair of repairs) {
    let any = false;
    lines.forEach((line, index) => {
      let after = line;
      for (const quote of ['\'', '"', '`']) {
        // The new text may have the old one inside, so everything is replaced in one go.
        after = after.split(`${quote}${quoted(repair.selector, quote)}${quote}`).join(`${quote}${quoted(repair.fix, quote)}${quote}`);
      }
      if (after === line) return;
      any = true;
      lines[index] = after;
      changes.push({ line: index + 1, before: line, after, repair });
    });
    if (!any) missing.push(repair);
  }
  return { source: lines.join('\n'), changes: changes.sort((a, b) => a.line - b.line), missing };
}

/** After the script is fixed, the robot knows the elements by their new selectors. The next run looks at them again. */
export function accept(file: File, repairs: Repair[]): File {
  const elements = { ...file.elements };
  for (const { selector } of repairs) delete elements[selector];
  return { version: 1, elements, repairs: file.repairs.filter((repair) => !repairs.includes(repair)) };
}

/** Text for a pull request or an e-mail. */
export function report(repairs: Repair[]): string {
  if (repairs.length === 0) return 'Nothing changed on the site.\n';
  const rows = repairs.map((repair) => {
    const code = (text: string) => `\`${text.replace(/\|/g, '\\|')}\``;
    return `| ${repair.before} | ${repair.now} | ${code(repair.selector)} | ${code(repair.fix)} | ${Math.floor(repair.chance * 100)}% |`;
  });
  return ['| Used to be | Is now | In the script | Fix | Sure |', '| --- | --- | --- | --- | --- |', ...rows, ''].join('\n');
}
