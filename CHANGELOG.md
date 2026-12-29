# Flight log

## Platform fixes · 2026-12-29

- Boots catch the edge of a landing more reliably. Lifts move with the player from the moment of contact, and a long drop toward a lower deck no longer triggers an early respawn.
- Grass on the islands and exposed station rims supports walking and jumping. Low bridge joints and the step back onto a station work with starter equipment.
- Round pads leave their corners open. The next Deep orbit platforms appear when the route unlocks.

## 0.1.0 · First flight · 2026-12-28

[Play](https://nearbycoder.github.io/sky-relay/play/) · [Pilot guide](docs/controls.md) · [Roadmap](ROADMAP.md)

### From the first jump to Deep orbit

- Introduced Mica, the wind farm and eight connected districts. The campaign spans 80 recordings with branching paths, moving platforms, side trails, 80 workshops and eight hidden observatories.
- Added 45 movement abilities and enhancements, including variable-height jumps, dashing, wall movement, gliding, grappling and powered flight.
- Added eight courier types, individual courier cameras, a 3D route editor, waypoint orders, conditional transfers, construction and synchronized production.
- Added five resources, six upgrade trees, two prestige layers, 124 achievements, eight modes, daily seeds and custom challenge links.
- Added eight save slots, offline earnings, file export, recovery snapshots and optional mirroring to a user-selected file.

### Browser and tools

- Released a 120 Hz Blood simulation compiled to WebAssembly, the Bloodshot model and film pipeline, the WebGPU and WebGL 2 renderer and three original musical cues.
- Added automatic switching between keyboard and mouse, Xbox-style prompts and multi-touch controls. Game and site dropdowns share a custom listbox.
- Launched the embedded and standalone game, interactive courier and upgrade demonstrations, screenshots, trailer, world tour and opt-in community board.
- Measured 60 fps in the 16,000-courier benchmark on an Apple M5 Max at 1440 × 900 on both backends. See [test conditions](docs/verification.md#frame-timing-and-camera-tests) for limitations and reproduction steps.
