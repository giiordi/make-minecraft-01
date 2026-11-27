# make-minecraft-01

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/giiordi/make-minecraft-01/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/giiordi/make-minecraft-01/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**UPDRIFT** — a first-person voxel sandbox where gravity is a choice. Two islands share one sky: a warm one under your boots and a cold inverted one hanging above. Press **G** to fall upward, build and mine on both faces, bridge between them, and gather the six sky crystals before the void takes you.

Every block, colour, sound and line of code here is original. The world is seeded and procedural, the art is flat-shaded voxel faces with per-face variation, and all sound is synthesised in the browser with WebAudio — there are no textures, audio files or network requests at runtime.

## How to play

You start on the warm island. Three sky crystals wait below you and three hang from the inverted island overhead, each marked by a thin light beam.

- **Explore** the island for crystals, trees, boulders and lit seams.
- **Flip gravity** to fall up onto the inverted island; flip again to come back down. Blocks you place while inverted stay where you put them, so a good build spans both faces and bridges the gap.
- **Collect all six crystals** to clear the run. The HUD tracks crystals, time, altitude and which way gravity points.
- **Don't drift into the void** — below the lower island or above the inverted one ends the run. Restart with **R** or the button on the end screen.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move |
| Mouse | Look around (click the world to capture the mouse) |
| `Shift` | Sprint |
| Left click | Break block |
| Right click / `F` | Place block |
| `Space` | Jump |
| `G` | Flip gravity |
| `1`–`8` / mouse wheel | Choose a block |
| `R` | Restart |

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080>. The game is plain static files under `game/` — `index.html` plus ES modules, with Three.js vendored under `game/vendor/`. It plays offline, with no build step.

To produce the hand-in (`game/`, `screenshots/` and `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Screenshots

`screenshots/` holds four real renders of the game, taken with a headless browser through the `?shot=start|play|build|end&seed=7` hooks: the title screen, standing on the inverted island, a wooden deck built against gravity, and the six-crystal win screen.

---

<sub>Entered on [make.fun](https://make.fun/?ref=v0wjehd6&utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
