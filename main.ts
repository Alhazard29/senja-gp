// SENJA GP — hand-in program (main.ts).
// Copies game/ and screenshots/ from beside this file to the output
// directory and writes /output/dossier.json with buildDossier from
// vendor/makefun-game.ts, the kit's copy, unchanged.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The program only creates directories and files inside the output
// directory; it never chmods or chowns the output directory itself.
import { cpSync, mkdirSync, writeFileSync, chmodSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function makeDir(path: string): void {
  mkdirSync(path, { recursive: true, mode: 0o755 });
  chmodSync(path, 0o755);
}

function fixPermissions(path: string): void {
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const full = join(path, entry.name);
    if (entry.isDirectory()) {
      chmodSync(full, 0o755);
      fixPermissions(full);
    } else if (entry.isFile()) {
      chmodSync(full, 0o644);
    }
  }
}

function countFiles(path: string): number {
  let n = 0;
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const full = join(path, entry.name);
    if (entry.isDirectory()) n += countFiles(full);
    else if (entry.isFile()) n += 1;
  }
  return n;
}

makeDir(join(out, 'game'));
makeDir(join(out, 'screenshots'));
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
fixPermissions(join(out, 'game'));
fixPermissions(join(out, 'screenshots'));

const dossier = buildDossier(out, caps);
const dossierPath = join(out, 'dossier.json');
writeFileSync(dossierPath, dossier);
chmodSync(dossierPath, 0o644);

const gameFiles = countFiles(join(out, 'game'));
const shotFiles = countFiles(join(out, 'screenshots'));
console.log(
  `senja-gp: game/ ${gameFiles} files, screenshots/ ${shotFiles} files, dossier.json ${dossier.length} bytes -> ${out}`,
);
