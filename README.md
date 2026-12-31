# Sky Relay

[**Play in your browser**](https://nearbycoder.github.io/sky-relay/play/) · [Watch the trailer](https://nearbycoder.github.io/sky-relay/) · [Pilot guide](docs/controls.md) · [What's next](ROADMAP.md)

[![Mica leaps across the Dormant Basin with a courier](public/art/sky-relay.webp)](https://nearbycoder.github.io/sky-relay/play/)

Mica wakes up in a wind farm with a scarf, a parcel and a line of dark machinery. Jump the gaps to the first relay. A little yellow courier can learn the trip you just made. Go back, cut across the launch pad with a second jump and watch every delivery on that line speed up.

**Sky Relay** is a third-person 3D platformer and incremental automation game. Play the whole game in the browser without an account. Run straight through a station to continue. The skyways fork, climb and rejoin across eight districts. A route is a recording between two stations. You can turn around and walk back.

| Sunrise Steps                                                                | Pick a path                                                                 |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![Mica starting a delivery at Sunrise Steps](docs/images/sunrise-steps.webp) | ![The first junction with both routes available](docs/images/junction.webp) |

## In the first release

- **Explore.** Follow 80 campaign routes from Dormant Basin to the Singularity. Look behind falling water, climb out of sight of the main path and find permanent upgrades in 80 sheltered workshops and eight observatories.
- **Move.** Build momentum with short hops, slides, wall runs, grapple swings, rail rides, gliding and flight. Six upgrade trees have 82 distinct nodes, including 45 mobility skills and enhancements, with 1,091 ranks in all.
- **Automate.** Deploy eight courier models. Follow one individual through its whole trip, adjust a recorded line in 3D and route a share of its output to another resource. Place and upgrade 12 kinds of infrastructure across three grades.
- **Grow.** Earn Energy, Flux, Matter, Resonance and Singularity Cores. Ascend, rekindle the network, collect 124 achievements and continue into generated skyways.
- **Experiment.** Campaign, Sandbox, Optimization, Speedrun, Minimalist, Daily Network, Endless and shareable Custom challenges run on the same simulation.

This is the first public playable build. The [roadmap](ROADMAP.md) separates its content from longer-term goals. Campaign length has yet to be measured with human players.

## Start playing

Hold **W** and jump **Space** over the gaps. Drag to look around. On a standard gamepad use the **left stick** and **A**. On a touchscreen hold the left stick and tap the gold jump button. The interface switches between keyboard, Xbox-style and touch prompts during play. See [all controls and accessibility settings](docs/controls.md).

Buy **Double jump** and deploy a **Runner** after the first delivery. Try the high pad on the left. For a hidden workshop, return to Sunrise Steps and jump right from the second platform towards the waterfall.

The game prefers WebGPU on a secure origin and also supports WebGL 2. Try Low under Settings → Display on a slower device. Enable sound with the speaker control. Saves belong to this browser and origin. Export a copy from the Saves panel before clearing browser data. Campaign and Endless continue earning while you are away.

## Run locally

Use Git and Node.js 24 or newer with npm. The repository includes the compiled Blood module, generated GLB, textures and media. A frontend change needs only the web toolchain.

```sh
git clone https://github.com/nearbycoder/sky-relay.git
cd sky-relay
npm ci
npm run dev -- --port 5198
```

Visit [the site](http://127.0.0.1:5198/) or [start the game](http://127.0.0.1:5198/play/). Use the development server so that module, asset and WebAssembly requests work.

| Task                                                   | Command                                        |
| ------------------------------------------------------ | ---------------------------------------------- |
| Check formatting and types                             | `npm run check:format` and `npm run typecheck` |
| Run the simulation suite                               | `npm test`                                     |
| Exercise ten platform phases and a year of daily seeds | `npm run test:extended`                        |
| Install the browser for UI tests                       | `npx playwright install chromium`              |
| Test gameplay, controls, saves and the website         | `npm run test:browser -- --workers=1`          |
| Fetch the pinned native authoring tools                | `npm run bootstrap`                            |
| Test Blood and refresh WebAssembly                     | `npm run test:blood` and `npm run wasm`        |
| Generate models and material maps                      | `npm run models` and `npm run materials`       |
| Build the static release at a domain root              | `npm run build`                                |

The engine uses Blood 0.0.28. Bloodshot v0.1.1 keeps its own compiler for models and film. See [asset generation](docs/assets.md) for their exact revisions, linker, platform and media requirements. The [verification guide](docs/verification.md) covers automation, rendering benchmarks, browser smoke tests and Pages deployment.

## How the project fits together

| Directory                         | Contents                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------- |
| [engine/core](engine/core)        | Blood movement, collision, route validation and sampling, economy, persistence math and materials |
| [engine](engine)                  | Browser runtime, Wasm bindings, controls, sound, streaming renderer, lighting and cameras         |
| [worlds](worlds)                  | District definitions, station graph, authored paths, hidden places and seeded layouts             |
| [game](game)                      | Simulation session, fleet, upgrade trees, construction, prestige, modes, saves and UI             |
| [bloodshot](bloodshot)            | Procedural character, robot, machine and environment assemblies, studio and launch film           |
| [website](website)                | Landing page, interactive demos, community board and shared dropdowns                             |
| [public](public)                  | Deployable assets, prebuilt Wasm, movies and third-party notices                                  |
| [tests](tests) and [tools](tools) | Input-driven pilots, browser tests, benchmarks, build scripts and capture tools                   |

The deterministic core runs at 120 Hz in WebAssembly. A TypeScript host handles browser APIs, game content and orchestration. The real-time renderer uses Three.js and shader nodes. Bloodshot generates the models and renders the studio stills and cinematic opening offline.

Read the [architecture](docs/architecture.md), [automation guide](docs/automation.md), [economy notes](docs/balancing.md) and [contributor guide](CONTRIBUTING.md). See the [changelog](CHANGELOG.md) for release notes or [report an issue](https://github.com/nearbycoder/sky-relay/issues/new/choose). Keep personal data and save files out of public reports.

## License and credits

[MIT](LICENSE) covers project source and the compiled simulation. [CC BY 4.0](ASSETS.md) covers the contributors' rights in original media. See the [third-party notices](THIRD_PARTY.md) and [art and sound notes](docs/art-direction.md) for credits and provenance, including the generated cover illustration and score.
