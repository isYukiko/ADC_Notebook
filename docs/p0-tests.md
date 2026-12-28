# P0 editor checks

Run `npm run test:p0` from the repository root on an interactive Windows desktop. Use the project's installed Electron and TypeScript dependencies. The desktop runner also requires a resolvable Playwright installation (tested with 1.62.1). If Playwright is supplied by a separate offline toolchain, set `NODE_PATH` to its node_modules directory. Check resolution with `node -p "require.resolve('playwright')"`. The tests use Electron directly and do not download a browser.

## Scope

- `tests/shell/p0-model.test.ts` loads the compiled selection machine. A separate transition table enumerates the reachable abstract states of three tags, one table and one active editor. Breadth-first exploration uses the shortest setup path for each state. It checks edit ownership, read-only guards, selection, stale blur and release events. Range checks separately exercise four tags, reverse ranges, Ctrl+Shift and removal of the anchor. These checks are also part of `npm run test:all`.
- `tests/shell/p0.cjs` drives a real Electron window with a temporary profile, synthetic project and temporary shortcut bindings. The matrix compares the document, visible selection, editor values and command state before and after keyboard input. The burst cases include actual double clicks, immediate undo/redo pairs and transitions between editors.
- The randomized suite uses xorshift32. A text model tracks values, active tag and editing mode. A grid model tracks two cells, style history and redo invalidation. Each step checks the actual DOM or controller state. The default run uses three seeds, each with 60 steps in each model. Replaying a seed fixes the action order, not OS scheduling.

## Reproduction

After building, use PowerShell to narrow a failure to one group. The available groups are `matrix`, `burst`, `random` and `all` (default).

```powershell
$env:ADC_SUITE = 'random'
$env:ADC_SEEDS = '618'
$env:ADC_STEPS = '60'
node tests/shell/p0.cjs
```

Pass a portable executable path as the first argument to check a specific build. With no argument the runner starts the compiled source in dist. Unset the three variables before a normal run.

On failure the runner prints the case, seed when applicable, action trace and error, exits nonzero and retains the temporary directory for investigation. A successful run removes only its own generated directory. No user project is opened. Keep the desktop available and avoid interacting with the test window during a run.

These bounded checks complement the existing interaction suite. They do not exhaust all possible input sequences, geometry, clipboard fidelity or long-running performance cases.

## Page jump regression

Run `npm run test:viewport` separately to test scrolling without the full interaction suite. The command uses the same isolated Electron harness and Playwright setup as P0. After building, `node tests/shell/p0.cjs --viewport` also works. Add a portable executable path to check a packaged build. The suite uses copy and paste with synthetic data and replaces the Windows clipboard.

The probe samples the visible anchor's bounding rectangle in CSS pixels on animation frames before, during and after each operation. It also records document and table scroll offsets. Every action starts after intentional navigation or zoom. Horizontal or vertical displacement of at least 2 CSS pixels, a missing anchor or insufficient samples fails the check, even if the final displacement is zero. Scroll changes are diagnostic because layout compensation can keep the visible content stationary.

Calibration requires a stable baseline and two detected one-frame movements (vertical scroll and horizontal content shift). The scenarios cover single and spread layouts, clipped cells, offscreen range selection in both directions, a locked table with a merged column, insert/undo after wheel movement, document tags and image properties. Inspect the failure trace for the action, peak time, displacement and final offsets. The observation window is bounded and cannot guarantee detection of later asynchronous changes or movements between sampled frames.

### Boundary and interaction tests

Run `node tests/shell/p0.cjs --boundaries` after building, or append the path to the portable executable. This subset uses an isolated library, generated PNGs and synthetic documents. It does not need the system clipboard. It also runs as part of `--viewport`. To repeat a single group, set `ADC_BOUNDARY` to `calibration`, `heading`, `switch`, `fold`, `grid` or `zoom` before using `--boundaries`. Unset the variable for a complete boundary run.

| Group | Scenario and failure criteria |
| --- | --- |
| calibration | A stationary anchor and a one-frame 1 px shift pass. A 2 px horizontal shift and a 15 px vertical scroll must be detected even after they reverse. |
| heading | Start with 79, 80 or 81 blocks. Cross the threshold in both directions with heading Enter, Alt+Enter, Delete, undo and redo. Verify focus, content, counts and viewport position. |
| switch | Check every displayed tab against its own saved location from its first frame. Exercise rapid return, editing and history, a tall paragraph and two real images released in reverse order after the initial restore period. |
| fold | Insert and remove content around nested folds, insert into a closed branch and confirm deletion of the entire collapsed subtree. Follow a surviving anchor through undo and redo. |
| grid | Use a locked wide grid with a vertically merged first column. Insert and delete next to a zero, replay history, scroll across screens and insert again. Verify the actual cell, focus, span, values and dimensions. |
| zoom | Derive the single/spread boundary from the pane width. Compare the expected scaled anchor with every preview and committed frame. Changing columns is allowed. Subsequent drift or losing the reading position fails. |

The `checked` counter includes attempted probes. The `failures` counter counts failed scenarios, which can contain multiple failing transitions. A failed check returns a nonzero exit code. See the [packaged build findings](viewport-boundary-report.md) for the known reproductions.
