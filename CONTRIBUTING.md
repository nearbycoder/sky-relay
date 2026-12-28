# Contributing to Sky Relay

Play a delivery, automate it and try the shortcut before changing the economy. See the [pilot guide](docs/controls.md), [local setup](README.md#run-locally) and [architecture](docs/architecture.md).

## A useful change

Start with a branch from main. Describe the problem or the experience you want to improve, what changed and how you tested it. A short before-and-after clip helps with movement or visual changes. Include the graphics preset, browser and input method. Keep personal details, local saves, editor caches and generated intermediate files out of the repository.

Run `npm run format`, `npm run typecheck` and `npm test`. Use the [verification guide](docs/verification.md) to choose extended and browser checks. Commit a regenerated Wasm or model library when its source changes. Keep related tests and documentation with the change. For large changes, use the [issue templates](https://github.com/nearbycoder/sky-relay/issues/new/choose) to discuss the design.

## Add content

### A route or district

1. Start with a copy of one [itinerary](worlds/itineraries.ts) on a development branch. Set the route name, obstacle sequence, resource, payout, condition and par. Follow [routes.ts](worlds/routes.ts) into the [Blood layout](engine/core/src/world.blood) if you need a new tile.
2. [Topology](worlds/topology.ts) assigns junctions and matching fork endpoints. Check forward and backward traversal. Allow enough clearance for a landing at speed and for the return from a [hidden workshop](worlds/hollows.ts).
3. Give new scenery a palette and a distinct silhouette in [climate.ts](worlds/climate.ts), [district.ts](engine/rendering/district.ts) and [terrain.ts](engine/rendering/terrain.ts). Check light and shadow, the far view, both approaches and all camera angles.
4. For an extra district, extend the ten-route ranges, elevations, gate table, map, final-route handling, save validation and achievements together. Search for the current bounds `79` and `80`. Preserve existing route IDs and reserve generated challenge ID ranges. Include a save migration if a recorded path would move.
5. Add a pilot plan to [the traversal harness](tests/pilot.ts), demonstrate it with ordinary movement input and verify the [campaign](tests/campaign.test.ts). Update the website gallery and the route counts.

### A movement skill or upgrade

- Give the node a stable ID in [upgrades.ts](game/economy/upgrades.ts). Set its branch, price, growth, limit, prerequisite and unlock district. The purchase check and UI preview should agree.
- Pass the rank into `configure` and document any changes to the [Wasm views](engine/core.ts). Implement movement in [movement.blood](engine/core/src/movement.blood). Preserve buffered inputs, jump release, platform velocity and analog controls. Declare which courier capability the recording requires.
- Wire a new action through [device controls](engine/input.ts), keyboard rebinding, the gamepad map, touch actions and contextual hints. Add a clear effect, a preview and a test for reaching the next landing with and without the skill.
- For a new tree, extend the branch list, icons, menu, navigation and the persistence rules used by Ascension. Test lock reasons, maximum ranks, prices and save migration.

### A courier model

Define its geometry in [couriers.blood](bloodshot/couriers.blood), extend the [export grid](bloodshot/studio.blood) and [packing list](tools/pack.ts), then follow the [asset guide](docs/assets.md). Add its model, price, district, motion mask, speed, load and specialization to [network.ts](game/automation/network.ts). Keep existing model indices stable. Extend the fleet array and codec together, including migration of old eight-model saves. Test the order schedule, compatibility, model selection, individual inspection and aggregate rate. Add the new model to the website turntable and profile list.

### Infrastructure or a production rule

Add a blueprint, socket group, price, grade behavior and placement check to [infrastructure.ts](game/infrastructure.ts). Physical additions need a collider, scene geometry and an editor preview. Economic additions belong in the [network calculation](game/automation/network.ts). Ensure the quote matches the wallet debit and disallow removal that would invalidate a fleet.

Check the same deployment before and after changing the camera, opening a menu, saving and reloading, and catching up offline. If a rule changes rate at a threshold, handle that boundary in [offline.ts](game/saves/offline.ts). Test a small count, a large count, zero, paused production and an oversized import.

## Interface and accessibility

Keep the central view clear during jumps. Provide a readable keyboard, gamepad and touch path to every action. Use the [shared custom list](website/choices.ts) for new dropdowns. Check keyboard focus restoration, cancellation, typeahead, the D-pad, large text, left-handed touch, a narrow portrait screen and landscape with short vertical space. Respect sound and reduced-motion settings. For new screen designs, consult original concept references through the OpenGame Game UI Database and record useful links in [art direction](docs/art-direction.md). Create original artwork and layouts.

## Rights

Submit only work you are entitled to share. Contributions to source use the [project MIT license](LICENSE). Original media contributions use the [asset license](ASSETS.md). Include provenance, any required third-party notices and a reproducible source where possible.
