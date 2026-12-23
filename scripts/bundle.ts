/** Builds what runs inside the page, and the package. */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';

export async function pageScript(): Promise<string> {
  const { outputFiles } = await build({ entryPoints: ['src/core/inside.ts'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2022', legalComments: 'none' });
  return `// Made by \`npm run bundle\` from src/core/inside.ts\nexport const pageScript = ${JSON.stringify(outputFiles[0]!.text.trim())};\n`;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/bundle.ts')) {
  writeFileSync('src/node/page-script.ts', await pageScript());
  await build({ entryPoints: { index: 'src/node/index.ts', cli: 'src/node/cli.ts' }, bundle: true, splitting: true, platform: 'node', format: 'esm', target: 'node20', outdir: 'lib', external: ['playwright-core'], logLevel: 'warning' });
  execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '--outDir', 'lib/types', '--rootDir', 'src'].concat(['--project', 'scripts/types.json']), { stdio: 'inherit' });
}
