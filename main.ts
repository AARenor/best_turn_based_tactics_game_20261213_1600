// Ashfall Causeway, a turn-based tactics game: the program that hands it in.
// The game is this directory's game/ folder, plain static files (index.html and ES modules under
// game/src/, no library, no network). This program copies game/ and screenshots/ to /output and
// writes /output/dossier.json with the vendored make.fun library. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}


// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first. Each line names the check that refused, the path that did it (the first relative to dir), why it refused
 * (what cap it crossed), and the fix for it.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const refusals: string[] = [];
  const root_abs = join(dir, root);

  // Check root/ exists
  if (!existsSync(root_abs)) {
    refusals.push(`${root}/ does not exist: nothing to build`);
    return refusals;
  }

  const stats = lstatSync(root_abs);
  if (!stats.isDirectory()) {
    refusals.push(`${root} is not a directory`);
    return refusals;
  }

  // Count files and bytes, spot symlinks and long paths
  let file_count = 0;
  let file_bytes = 0;
  let dir_count = 1; // root/ counts as 1 entry
  let max_path_bytes = 0;

  function walk(here: string, path_prefix: string) {
    const files = readdirSync(here, { withFileTypes: true });
    for (const file of files) {
      const path = join(here, file.name);
      const path_rel = join(path_prefix, file.name);
      const path_bytes = Buffer.byteLength(path_rel, 'utf-8');

      if (path_bytes > max_path_bytes) max_path_bytes = path_bytes;
      if (path_bytes > caps.game_path_max_bytes) {
        refusals.push(
          `${root}/${path_rel}: path is ${path_bytes} UTF-8 bytes, over the ${caps.game_path_max_bytes} cap`,
        );
        return;
      }

      if (file.isSymbolicLink()) {
        refusals.push(`${root}/${path_rel}: is a symlink, not a plain file or directory`);
        return;
      }

      if (file.isDirectory()) {
        dir_count++;
        walk(path, path_rel);
      } else if (file.isFile()) {
        file_count++;
        const file_stat = lstatSync(path);
        file_bytes += file_stat.size;

        if (file_stat.size > 1048576) {
          // 1 MiB check
          refusals.push(`${root}/${path_rel}: ${file_stat.size} bytes, over 1 MiB`);
          return;
        }
      }
    }
  }

  walk(root_abs, '');

  if (refusals.length) return refusals;

  const total_entries = file_count + dir_count;
  if (total_entries > caps.game_max_files) {
    refusals.push(
      `${root}/ and its subdirectories hold ${total_entries} entries (files and directories), over the ${caps.game_max_files} cap`,
    );
  }

  if (file_bytes > caps.game_max_bytes) {
    refusals.push(`${root}/ files are ${file_bytes} bytes in all, over the ${caps.game_max_bytes} cap`);
  }

  // Check index.html size
  const index_html_path = join(root_abs, 'index.html');
  if (existsSync(index_html_path)) {
    const index_stat = lstatSync(index_html_path);
    if (index_stat.size > INDEX_HTML_MAX_BYTES) {
      refusals.push(
        `${root}/index.html is ${index_stat.size} bytes, over the ${INDEX_HTML_MAX_BYTES} cap`,
      );
    }
  }

  return refusals;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  const refusals = dossierRefusals(dir, root, caps);
  const lines = [`main.ts: no dossier.json written: buildDossier refuses this entry (${refusals.length} reason${refusals.length === 1 ? '' : 's'}):`];

  for (const r of refusals) {
    lines.push(`  ${r}`);
  }

  // Wrap buildDossier's error message
  lines.push(`(${err.message.replace(/^buildDossier: /, '')})`);
  return lines.join('\n');
}
