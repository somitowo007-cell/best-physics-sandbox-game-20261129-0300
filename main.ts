// Tinkerfall Yard — make.fun entry point (v2 rewrite).
// Copies game/ and screenshots/ into the output directory, then writes
// dossier.json with the vendored make.fun library. Runs under Node 22
// with no build step: `node main.ts` (MAKEFUN_OUTPUT_DIR overrides /output).
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
const parsed = JSON.parse(dossier.toString());
console.log(`dossier.json written to ${outDir} (${dossier.length} bytes, schema ${parsed.schema || 'makefun/dossier/v1'})`);
