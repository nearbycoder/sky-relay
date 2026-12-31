# Rebuilding the game assets

[Architecture](architecture.md) · [Art and sound](art-direction.md) · [Asset license](../ASSETS.md)

Everything needed to play ships under [public](../public). Use the native pipeline when changing the simulation, procedural models or rendered media. The commands below assume the repository root and `npm ci`.

## Pinned tools

| Tool                                                                                              | Revision                                           | Role                                             |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------ |
| [Blood](https://github.com/anomalyco/blood/releases/tag/v0.0.28)                                  | 0.0.28                                             | Native tests and WebAssembly                     |
| [Blood](https://github.com/anomalyco/blood/tree/f3fc22cb0beab5bef698feaf274a7d472deb61af)         | 0.0.23, `f3fc22cb0beab5bef698feaf274a7d472deb61af` | Bloodshot scene compiler only                    |
| [Bloodshot](https://github.com/anomalyco/bloodshot/tree/ff7732d4d40683674059ffa9d87e336167136947) | v0.1.1, `ff7732d4d40683674059ffa9d87e336167136947` | GLB export, path-traced portraits and film       |
| LLVM LLD                                                                                          | Rebuilt with Clang and LLD 21.1.8                  | `wasm-ld` links the simulation                   |
| Node.js                                                                                           | 24 or newer                                        | TypeScript, glTF packing, PNG output and capture |

Run `npm run bootstrap -- --engine-only` for the simulation. The [installer](../tools/install-blood.sh) verifies the Blood archive by SHA-256 and extracts it under `.tooling`. Install Clang 16 or newer for native builds.

For art and film, run `npm run bootstrap`. [bootstrap.sh](../tools/bootstrap.sh) also checks out Bloodshot in `.tooling/bloodshot`, checks its exact commit and asks its setup script for the matching compiler. The upstream installer verifies the archives. Git, Bash, curl, tar and rsync are needed. Supported compiler bundles include macOS arm64, Linux x86-64 and Linux arm64. Follow the [pinned native setup guide](https://github.com/anomalyco/bloodshot/blob/ff7732d4d40683674059ffa9d87e336167136947/docs/setup.md) for platform-specific graphics and media dependencies. Native scene generation for this release was performed on Apple silicon.

Install LLD separately for the browser module. The [build script](../tools/core.sh) looks on PATH and in common Homebrew locations. Set `BLOOD_WASM_LD` to an absolute path to select a different installation. `BLOOD_BIN` overrides the compiler for core commands. Model generation uses the pinned copy.

## Simulation and surfaces

```sh
npm run bootstrap -- --engine-only
npm run test:blood
npm run wasm
npm run materials
npm test
```

The build compiles [relay](../engine/core/package.blood) as a `wasm32-unknown-unknown` cdylib. The result is [public/relay.wasm](../public/relay.wasm). Check it in together with a core change so web contributors can run without a compiler.

[materials.mjs](../tools/materials.mjs) invokes `relay_material` in that very module. The [kernel](../engine/core/src/materials.blood) generates tileable patterns, surface channels and normals. Sharp packs six 384 × 384 PNGs. Inspect ceramic at grazing angles, basalt in shadow and lagoon normals with the reflection turned on.

## Model library

```sh
npm run models
npm run stills
```

[models.sh](../tools/models.sh) assembles the following sources in order, builds the scene and exports `build/raw.glb`. Edit the files under [bloodshot](../bloodshot). The generated copy in `.tooling` is replaced by the next build.

| Source                                        | Contents                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------- |
| [kit.blood](../bloodshot/kit.blood)           | Geometry handles, surface palette and common helpers                       |
| [pilot.blood](../bloodshot/pilot.blood)       | Mica's pivoted parts and scarf                                             |
| [couriers.blood](../bloodshot/couriers.blood) | Eight courier silhouettes                                                  |
| [foundry.blood](../bloodshot/foundry.blood)   | Deck, pad, terminal, reactor, gate, rotor, crystal, tree, pipe and sweeper |
| [launch.blood](../bloodshot/launch.blood)     | Cinematic assembly, motion and camera                                      |
| [studio.blood](../bloodshot/studio.blood)     | Export grid, studio lighting, asset selection and render entry point       |

The export grid uses four-metre spacing on X. [pack.ts](../tools/pack.ts) groups parts by grid position, transforms geometry back to the local pivot, bakes vertex colours and builds a reduced triangle version with meshoptimizer. The runtime loads 23 named meshes and their 23 `_far` counterparts from [relay.glb](../public/models/relay.glb). Check [manifest.json](../public/models/manifest.json) for unexpected changes to triangle counts or bounds.

When adding a module, extend the grid loop and the name list together. Keep joint origins stable. A mesh centred on its bounding box may rotate incorrectly at the shoulder or motor. Check the normal and distant versions against the same animation in the live renderer.

The stills command requires `cwebp`. Assets 1 through 9 are the pilot and the eight courier portraits. The script skips current outputs. To rebuild one unchanged portrait, move its existing `public/art/unit-N.webp` aside before running the command.

## Game captures and trailer

Install Chromium with `npx playwright install chromium` and make FFmpeg with H.264, AAC, libvpx-vp9 and libopus encoding available on PATH. Start `npm run dev -- --port 5198` in one terminal. In another, run

```sh
npm run gallery
npm run film
npm run capture
npm run trailer
```

- [gallery.mjs](../tools/gallery.mjs) captures eight in-engine district views on High. `npm run gallery -- 2` captures just Canopy Network.
- [film.sh](../tools/film.sh) renders asset 10 to `build/launch.mp4` with Bloodshot. The sequence is five seconds at 1600 × 900 and 30 fps.
- [capture.mjs](../tools/capture.mjs) records fixed-step gameplay and camera shots from a local development session. Each 30 fps frame advances four simulation ticks. Set `RELAY_ORIGIN` if the development server uses a different port.
- [edit.mjs](../tools/edit.mjs) renders title cards and assembles the trailer, district tour and four movement clips. [webm.mjs](../tools/webm.mjs) then makes VP9 and Opus alternatives up to 1280 × 720 for browsers without H.264. Run `npm run webm` to rebuild only the missing or older alternatives from the shipped MP4 files. The final files live under `public/media`. Intermediates stay under `build`.

The cover illustration, three finished instrumental tracks and vector wordmark are stored directly in the repository. The [art notes](art-direction.md) record how the illustration and tracks were made. Rebuilding the game reuses those files. Generative prompts cannot reproduce their exact bytes.

Review the resulting GLB, PNGs, stills and movies before committing. A local repeat build of the simulation, material maps and packed models produced identical files on the release machine. Image and video encoding can vary across operating systems and tool versions.
