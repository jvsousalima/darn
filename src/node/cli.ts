#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { accept, fixScript, report } from './fix';
import type { File } from './robot';

const HELP = `darn: the repairs that your robot made

  darn show robot.json              what changed on the site and the fixes
  darn fix robot.json script.ts...  puts the new selectors in the scripts
`;

const [command, memory, ...scripts] = process.argv.slice(2);
if (!memory || !['show', 'fix'].includes(command ?? '') || (command === 'fix' && scripts.length === 0)) {
  console.log(HELP);
  process.exit(command === undefined || command === '--help' ? 0 : 1);
}
for (const path of [memory, ...scripts]) {
  if (existsSync(path)) continue;
  console.error(`There is no file ${path}.`);
  process.exit(1);
}
const file = JSON.parse(readFileSync(memory, 'utf8')) as File;
if (command === 'show') {
  console.log(report(file.repairs));
} else {
  const used = new Set<File['repairs'][number]>();
  for (const script of scripts) {
    const { source, changes } = fixScript(readFileSync(script, 'utf8'), file.repairs);
    if (changes.length === 0) continue;
    writeFileSync(script, source);
    for (const { line, before, after, repair } of changes) {
      used.add(repair);
      console.log(`${script}:${line}\n- ${before.trim()}\n+ ${after.trim()}\n`);
    }
  }
  const left = file.repairs.filter((repair) => !used.has(repair));
  for (const { selector, fix } of left) console.log(`${selector} is not written in these scripts as a whole text. The new one is ${fix}`);
  writeFileSync(memory, `${JSON.stringify(accept(file, [...used]), null, 2)}\n`);
  if (left.length > 0) process.exitCode = 1;
}
