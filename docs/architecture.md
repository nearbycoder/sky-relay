# Inside Sky Relay

[Controls](controls.md) · [Automation](automation.md) · [Economy](balancing.md) · [Authoring](assets.md) · [Testing](verification.md)

## From a keypress to a delivery

[game/main.ts](../game/main.ts) starts the Wasm module, loads a slot, connects the input devices and creates the viewport. The browser host owns events, time, storage, media and rendering. The gameplay loop can also run in Node without a DOM, a canvas or a GPU.

1. [Controls](../engine/input.ts) reads pointer, key and gamepad state, queues discrete presses and transforms the requested direction relative to the camera. [Gamepad navigation](../engine/gamepad.ts) and [touch actions](../game/ui/touch.ts) give panels and the pilot different bindings.
2. An accumulator advances [Session](../game/session.ts) in steps of 1/120 second. It accepts up to 120 ms from a single visible frame. The world stream evaluates moving platforms before the collision step. New presses are consumed once, even if one frame contains several steps.
3. The [Blood controller](../engine/core/src/movement.blood) advances velocity, support, traversal actions and collisions. The session resolves pickups, route goals, hazards, hidden discoveries and station changes. A successful recording feeds the [network](../game/automation/network.ts).
4. Wallets accrue every twelve steps. Faster trips, new structures and purchases invalidate the current network calculation. A separate menu clock keeps production going while the player examines a panel. Timed modes use a wall clock. Offline intervals use [bounded integration](../game/saves/offline.ts).
5. The [viewport](../engine/rendering/renderer.ts) interpolates the last two physics poses. Recorded samples, collision checks and money always use simulation time. Events trigger the HUD, sound, haptics and the reusable particle pool.

The first run and the interactive website demonstration use the same [sample inputs](../game/automation/demonstration.ts) in tests. Production gameplay is controlled by the player. Development-only capture and inspection hooks are removed from the static build.

## Blood and WebAssembly

[engine/core](../engine/core) is a freestanding Blood library. It exports a C-compatible collection of operations and needs no host imports. [Core](../engine/core.ts) loads its bytes, initializes constructors and reserves 512 KiB of aligned working space. Typed views stay live across steps. Each Blood slice is passed as a byte offset and element count.

| View     | Layout                                                                                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Player   | 40 doubles. Position 0–2, velocity 3–5, support 6, current actions 16, accumulated capability mask 17, ground probe 19.                                           |
| Controls | 48 doubles. Buttons, movement axes, equipment, environmental modifiers and the active tuning from `configure`.                                                    |
| Tiles    | Up to 512 records of 12 doubles. Centre and dimensions, platform displacement, kind and local parameters. Support is the record index plus one. Zero is airborne. |
| Economy  | Five balances and five rates. Values use log base 10.                                                                                                             |
| Trace    | Up to 24,000 doubles, five per sample. A separate eight-value result holds interpolated position, tangent, action and sample index.                               |
| Scratch  | Separate regions for recipe input, world layout output and streaming save checksums.                                                                              |

Entity data lives in compact component arrays and indexed records. A route ID joins the recording, crew counts, installed equipment, world span and rendering chunk. The renderer can discard a chunk while retaining the economic entity. The [courier camera](../engine/rendering/inspection.ts) instantiates the same compiled module with isolated memory. Remote camera movement leaves the pilot's in-progress recording and platform offsets intact.

## One connected world

[Itineraries](../worlds/itineraries.ts) define named routes and their obstacle sequences. The [Blood layout kernel](../engine/core/src/world.blood) generates local coordinates. [Topology](../worlds/topology.ts) brings each pair of alternatives to a common end position. Each of eight districts spans six consecutive junction intervals, with two shared paths and four forks. There are 80 recordings across 48 intervals. Endgame junctions extend the graph.

[WorldStream](../worlds/stream.ts) keeps the active route, its twin and up to two reachable junctions in both directions. Each span receives an offset and a slice of the collision array. Entering an adjacent span translates the player, camera and world by the same displacement. The player retains movement, including momentum over a station. Discovered stations also permit explicit fast travel.

[Island outlines](../worlds/islands.ts) are shared by rendering and the world stream. The stream appends exposed turf and station rims after the route tiles, keeping their support indices separate from route objectives. Changing graphics quality can vary the plants and rocks without moving a landing. The submerged foundation in the first basin has no walking surface.

The controller sweeps the boots against each platform in relative coordinates. At touchdown, a lift carries the player for the remainder of the step. Descending boots can catch a shallow edge, while a deeper miss slides down the face of a rectangular deck. Low joints let the player walk onto bridges and back up from station grass. Rising jumps can still pass through the underside. Round pads and turf use elliptical footprints. A long drop checks for lower landings before triggering a respawn.

[Hidden workshops](../worlds/hollows.ts) place side trails and return paths off the principal line. Each district's final route also has a climb generated by the [observatory kernel](../engine/core/src/observatory.blood). Their effects are stored separately from ordinary purchases and survive prestige. Placement, camera visibility and the accessible return pads are covered by tests.

## Real-time rendering

[Three.js](https://threejs.org/) supplies WebGPU and WebGL 2 backends, scene objects, glTF decoding and shader nodes. The project owns the scene construction, streaming policy, camera, animation, materials, draw batching and visual effects. [Bloodshot](https://github.com/anomalyco/bloodshot) is the offline modeler and renderer. No native tool is sent to a player's browser.

- **Surfaces.** [Blood material generation](../engine/core/src/materials.blood) turns procedural noise into repeatable ceramic, basalt and lagoon textures. Surface channels carry ambient occlusion, roughness and metalness. Separate normal maps give the flat geometry fine relief.
- **Light.** [Material and lighting nodes](../engine/rendering/light.ts) use view-dependent Fresnel rims, emissive face lamps, approximated subsurface scattering on crystals and nearby foliage, soft directional shadows and a two-light pool for active machinery. A depth-based ambient occlusion pass reinforces surface contact.
- **Water.** [Terrain](../engine/rendering/terrain.ts) places a reflected plane above a riverbed with moving caustic patterns. The reflector, render target, terrain buffers and waterfall stamp are reused when the local origin moves.
- **Atmosphere.** Distance fog blends with the procedural sky. Volumetric shafts use a ray march through the shadowed scene. Bloom softens bright emissive surfaces. The final image uses ACES filmic tone mapping.
- **Camera.** The boom retracts around walls and eases back. [Sightline](../engine/rendering/sight.ts) tests nearby prop bounds in spatial cells and checks moving rotors against their triangles. It masks obstructing instances and fades waterfall spray, sheets of water and returning couriers near the line of sight. Inspection always keeps the selected unit visible.
- **Streaming.** [Chunks](../engine/rendering/streaming.ts) draw low-detail silhouettes first, then activate detailed platforms, robots and machinery on approach. Foreground trees warm the foliage shader before the player crosses into Canopy Network. A background replacement waits one frame after landing. Cached materials and instance buffers avoid rebuilding the whole district.

| Quality  | Pixel ratio ceiling | Shadows and water                                    | Post-processing                                                 |
| -------- | ------------------: | ---------------------------------------------------- | --------------------------------------------------------------- |
| Low      |                0.83 | No shadow maps or planar reflector                   | Distance fog and tone mapping                                   |
| Balanced |                1.35 | 1,024 px shadow map and reduced reflection           | WebGPU adds 8-sample occlusion, 18-step shafts and bloom        |
| High     |                   2 | 2,048 px shadow map and higher resolution reflection | Both backends add 16-sample occlusion, 36-step shafts and bloom |

[Adaptive resolution](../engine/rendering/resolution.ts) samples active play in one-second windows. After two windows below 50 fps it reduces the 3D drawing buffer one step, down to 68% of the preset along each axis or a 0.6 pixel ratio, whichever is higher. A lower device ratio always wins. After six windows at 57 fps or higher it tries to restore detail. Failed recoveries lengthen the wait. Neither simulation timing nor the CSS size of the image, menus or controls changes. The benchmark and gallery tools disable adaptation for comparable results.

## Audio and interface

The [mixer](../engine/audio/mixer.ts) starts on user interaction. It crossfades three original recordings according to fleet size and district, ducks them in menus and suspends playback when the tab is hidden. Short action effects use Web Audio.

The HUD and menus are HTML over the gameplay canvas. [Shared dropdowns](../website/choices.ts) present a custom combobox and option list on both the website and game. The component handles focus, placement, scrolling, keyboard typeahead and cancellation. Gamepad navigation addresses the same active controls. Dedicated overlays handle the spatial editor and courier view.

## Saves and trust boundaries

[SaveStore](../game/saves/storage.ts) writes one of eight records in IndexedDB. A revision is checked and replaced in one transaction to protect against stale tabs. The store rotates a prior snapshot and uses a small synchronous recovery copy on exit where space permits. Local storage also supports settings and a fallback when IndexedDB is unavailable.

[The codec](../game/saves/codec.ts) migrates older files and validates their envelope, field types, bounds, route traces, skills, fleet capacity, construction sockets and transfer graph. Blood's streamed Adler-32 detects accidental damage. It provides no authenticity guarantee. The loader recalculates rates. A JSON export or a user-selected file mirror can transfer a journey between devices. The mirror requires a browser with file-system access and a provider-synchronized folder.

No hosted save service or background worker is required. The website fetches public scores from GitHub only on request. Entries are self-reported. [The board](../website/scores.ts) accepts structured score records and a player's submission opens a draft issue for them to review.
