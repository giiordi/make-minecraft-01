// Updrift's hand-in program (Node 22, standard library only): copy game/ and screenshots/ from this
// repository to /output (or $MAKEFUN_OUTPUT_DIR), then write /output/dossier.json with the kit's
// buildDossier so the judge reads the same summary the gate rebuilds.
import { cpSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
// Replace, don't merge: a file deleted from this checkout must not linger in a reused output directory and
// reach the judge (or the file caps) as a ghost.
for (const name of ['game', 'screenshots']) rmSync(join(out, name), { recursive: true, force: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps (see the kit's main.ts notes): only text_max_bytes shapes the bytes, the rest are
// the limits the scorer itself refuses an entry past, so failing here fails there.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

const dossierBytes = statSync(join(out, 'dossier.json')).size;
console.log(`Updrift handed to ${out}: game/, screenshots/ and dossier.json (${dossierBytes} bytes)`);
