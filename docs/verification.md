# Verification and deployment

[Run locally](../README.md#run-locally) · [Contributing](../CONTRIBUTING.md) · [Release workflow](../.github/workflows/release.yml)

## Before pushing

```sh
npm ci
npm run check:format
npm run typecheck
npm run test:extended
npx playwright install chromium
npm run test:browser -- --workers=1
```

Use `npm test` for the faster simulation pass. The extended command sets `PHASES=10` and `DAYS=366`. If the Blood sources changed, follow the [native build steps](assets.md) and rerun the tests with the new Wasm module.

| Coverage                                       | How it works                                                                                                                                                                                               |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Native Blood](../engine/core/src)             | Nine tests cover controller behavior, motion validation, grouped output, numbers, layouts and persistence.                                                                                                 |
| [Simulation](../tests)                         | 42 tests cover the Wasm gameplay loop, variable frame rates, adaptive resolution, route adoption, commands, construction, prestige, migration, offline caps and corrupt imports.                           |
| [Landings](../tests/landings.test.ts)          | Fast drops probe the centre and four edges of every active platform at four timings. Separate cases cover lift carry, short jumps, grass, bridges, deep drops and clear misses.                            |
| [Complete campaign](../tests/campaign.test.ts) | A fresh slot crosses 48 junction intervals with no warp, skipped time, free currency or retries. Every district tests a save round trip. The test compares velocity before and after each handoff.         |
| [Traversal](../tests/traversal.test.ts)        | Directional input and timed jumps exercise every route at ten starting phases, all 80 workshops and all eight observatories with their return paths. Tests for individual routes provide appropriate gear. |
| [Challenges](../tests/challenges.test.ts)      | A year of Daily Network seeds must both admit a recording and meet the economic target with the supplied budget.                                                                                           |
| [Browser](../tests/browser)                    | 18 Playwright scenarios cover the website, game, custom lists, editors, saves, remote camera, keyboard landings on rendered turf, Xbox-style prompts, controller drift and multitouch.                     |

The linked-save test supplies a temporary file inside the test browser's private filesystem. It uses the browser's file APIs to make an external edit, then checks both the bytes on disk and the warning in Saves. It does not connect to a personal cloud account.

Playwright starts the development server if necessary. The default port is 5198. The CI configuration uses port 5199, software WebGL 2, Low quality and a lower device pixel ratio. To repeat locally, stop any running development server first and set `CI=1` on the browser command. Gamepad input is supplied by a simulated standard controller. Phone and tablet tests use browser viewports and multitouch events. For the four-jump touch run, the browser clock advances in uneven steps between acknowledged finger events. This keeps automation delays off the jump timer while exercising the touch handlers, fixed-step physics and collisions. Physical controller, haptics, battery and real-device testing remain important.

## Frame timing and camera tests

Start `npm run dev -- --port 5198` separately and run the following sequentially on an otherwise idle system.

```sh
npm run test:sightlines
npm run benchmark
WEBGL=1 npm run benchmark
BOTS=16000 npm run test:crossings
WEBGL=1 BOTS=16000 npm run test:crossings
```

[The sightline check](../tools/sightlines.mjs) casts rays at 640 camera angles around workshops. The test includes translucent waterfalls alongside solid scenery. The simulation suite separately checks the lens cutaway against 19,200 fleet poses. The [workshop playthrough](../tests/browser/saves.spec.ts) checks that the first upgrade remains readable before the achievement alert and persists across a reload. [The benchmark](../tools/benchmark.mjs) warms up for 54 frames and measures 180 animation-frame intervals per configuration. [Crossings](../tools/crossings.mjs) records real controller inputs in a separate simulation, replays up to four seconds of approach and measures the next second beyond each junction. The linked fleet is set up by the stress harness. Set `SHOTS=1` to keep landing screenshots in `build`.

A local release run used Playwright Chromium on an Apple M5 Max, 1440 × 900, device scale 1. With 16,000 assignments the steady-state median was 16.7 ms on WebGPU and WebGL 2 at Low, Balanced and High. The 95th percentile was at most 16.8 ms. The nine Balanced crossings sampled 2,700 frames per backend. No interval in that run exceeded 16.8 ms. Peak measured CPU time for a crossing frame was 10.3 ms on WebGPU and 14.2 ms on WebGL 2.

These figures are animation-frame timestamps from a 60 Hz run on one computer. They do not measure motion-to-photon latency or predict performance on another GPU. The program displays representative instances, while the economic model counts every assignment. Run the tests again after changing material variants, shadow quality, camera visibility, draw counts or chunk lifetimes.

## Smoke-test the shipped site

```sh
SITE_BASE=/sky-relay/ npm run build
SITE_BASE=/sky-relay/ npm run preview -- --port 5218 --strictPort
```

Leave the static build running and use a second terminal.

```sh
npx playwright install chromium firefox webkit
npm run test:release
RELAY_BROWSER=firefox npm run test:release
RELAY_BROWSER=webkit npm run test:release
npm run test:release -- https://nearbycoder.github.io/sky-relay/
```

[The smoke test](../tools/smoke.mjs) uses a fresh browser context and visible UI. It plays a trailer, exercises the custom leaderboard dropdown, opens the embedded game and starts the dedicated page. It jumps on the visible stopwatch, buys Double jump, deploys a Runner and reloads. It expects the developer hook to be absent. The test makes no public submission.

## Deploy

The [Actions workflow](../.github/workflows/release.yml) checks pull requests and main. It separately compiles and tests the native core, builds the website with the checked-in module, runs the extended suite and drives Chromium. Only main can publish. A Pages artifact is deployed after both jobs pass.

For a fork, enable GitHub Actions as the Pages source in the repository settings. The workflow derives the base path from the repository name. Update the project links in [website/shared.ts](../website/shared.ts), the share metadata, documentation and package information before publishing a separate distribution. To host at the root of another static site, use `npm run build` and serve the entire `dist` directory over HTTPS. Keep the `play` directory, WebAssembly, model and media subpaths intact.

For a regression, reproduce it in a new slot or a copy of an exported save. Add a test before fixing it. To restore an earlier site, revert the offending change on main and let the same checks run. Preserve the ability to read saves created by any already published version.
