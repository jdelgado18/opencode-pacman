# AGENTS.md

Pac-Man clone in vanilla JS/HTML/CSS. No dependencies, no build step. README, UI text and commit messages are in Spanish — keep new user-facing strings in Spanish.

## Run and verify

- No `package.json`, bundler, linter, or tests. Open `src/index.html` directly in a browser, or run `python3 -m http.server` from `src/`.
- Verify changes by playing: arrows move Pac-Man, dots score 10, 3 lives, ghost contact resets positions, winning/high score overlays appear at 0 dots left.

## Wiring

- `src/index.html` loads four classic `<script>` tags in a fixed order: `maze.js` → `game.js` → `render.js` → `main.js`. There are no ES modules; files communicate through globals attached to `window` (`MAZE`, `createGame`, `update`, `draw`, `DIRS`, …). Adding `import`/`export` or `type="module"` breaks everything unless all files are converted.
- `src/js/maze.js` — layout as 31 strings of 28 chars; tile codes: `0` empty, `1` wall, `2` dot, `3` pen door. `MAZE` is the pristine template and must never be mutated; `createGame()` copies it into `game.grid`.
- `src/js/game.js` — state creation, movement, turning, collisions, scoring. `src/js/render.js` — canvas drawing, `TILE = 20`. `src/js/main.js` — requestAnimationFrame loop, keyboard, start/win/lose overlay.
- Canvas is 560×620 (28×31 tiles × 20 px); the same size is hardcoded in `#game-wrap` in `src/css/style.css`. Change canvas size, CSS, and `TILE` together.

## Movement invariants (easy to break)

- Speeds are cells per frame: Pac-Man `0.125`, ghost `0.1`. Turns, dot eating and ghost decisions only happen when `aligned()` detects a cell center, so any new speed must divide 1 evenly; otherwise actors drift off-grid and stop turning.
- Pac-Man is blocked by walls (`1`) and the pen door (`3`); ghosts are blocked only by walls. Row 14 is the tunnel and wraps horizontally.
- Ghost kinds: `hunter` chases greedily (Manhattan distance), `random` turns randomly; both avoid reversing except in dead ends.

## Spec-driven workflow

- This repo exists to practice spec-driven development. `.agents/skills/spec` (design a spec) and `.agents/skills/spec-impl` (implement an approved spec) are vendored and pinned in `skills-lock.json`; prefer re-syncing over hand-editing them, and expect local edits to be overwritten.
- Specs live in `specs/NN-slug.md` (the folder does not exist yet; start at `01`). `spec-impl` refuses anything whose state does not mean "Approved" and creates branch `spec-NN-slug`.
- Defaults from `specs/.spec-config.yml`: `AutoCreateBranch: true`, `AutoCommitSteps: false` (never commit unless the user asks).
