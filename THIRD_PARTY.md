# Credits and third-party notices

Sky Relay is a project of the Sky Relay contributors. Mica, the courier fleet and the skyways are original to this project. See the [art and sound notes](docs/art-direction.md) for the visual references and the origin of the music and cover art.

## Distributed software and type

The release includes the following notices under `public/licenses/`. The web build copies that folder to `dist/licenses/`.

| Work                                                                                              | Use                                                        | Notice                                               |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| [Blood](https://github.com/anomalyco/blood/tree/f3fc22cb0beab5bef698feaf274a7d472deb61af)         | Compiler and runtime support for the WebAssembly library   | [MIT, Anomaly](public/licenses/blood.txt)            |
| [Bloodshot](https://github.com/anomalyco/bloodshot/tree/ff7732d4d40683674059ffa9d87e336167136947) | Model generation, character portraits and the opening film | [MIT, Anomaly](public/licenses/bloodshot.txt)        |
| [Three.js](https://threejs.org/)                                                                  | GPU backends, scene graph, glTF loading and shader nodes   | [MIT, three.js authors](public/licenses/three.txt)   |
| [Lucide](https://lucide.dev/)                                                                     | Interface icons, including icons derived from Feather      | [ISC and MIT](public/licenses/lucide.txt)            |
| [Archivo](https://github.com/Omnibus-Type/Archivo)                                                | Display lettering                                          | [SIL OFL 1.1](public/licenses/archivo.txt)           |
| [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans)                                  | Body copy                                                  | [SIL OFL 1.1](public/licenses/plus-jakarta-sans.txt) |
| [Barlow Condensed](https://github.com/jpt/barlow)                                                 | Condensed italic lettering                                 | [SIL OFL 1.1](public/licenses/barlow-condensed.txt)  |

[Fontsource](https://fontsource.org/) provides the local font packages. No remote font requests are necessary.

## Development

The build uses [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/), [Prettier](https://prettier.io/), [tsx](https://github.com/privatenumber/tsx), [Playwright](https://playwright.dev/), [glTF Transform](https://gltf-transform.dev/), [meshoptimizer](https://github.com/zeux/meshoptimizer), [sharp](https://sharp.pixelplumbing.com/) and [FFmpeg](https://ffmpeg.org/). The [lockfile](package-lock.json) pins the npm dependency graph. Native authoring tools and their executables are installed separately. See the [asset guide](docs/assets.md).
