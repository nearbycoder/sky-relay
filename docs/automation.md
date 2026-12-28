# Teaching the fleet

[Start a run](https://nearbycoder.github.io/sky-relay/play/) · [Controls](controls.md) · [Balance equations](balancing.md)

## One trip changes the whole line

Run through the first ring, deploy one Runner and look back. Your new courier follows the route you took, including the height and timing of your jumps. Its return capsule arcs back to the first platform.

The opening demonstration in [demonstration.ts](../game/automation/demonstration.ts) uses ordinary movement commands. The four jumps take about 4.2 seconds. Buy Double jump, take the launch pad on the left and the demonstration crosses in about 3.0 seconds. The trip pays more often even with the same courier, payload and recall equipment.

| Ride along                                                | Watch the route                                                             |
| --------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![Following a Runner above a crystal](images/runner.webp) | ![Wide courier camera following the recorded trip](images/courier-cam.webp) |

Choose **Courier cam** in Couriers or Network. Pick a line, model and individual. The camera can find a particular courier even when the renderer is showing a sample of a much larger fleet. **Solo** isolates that courier. **Wide** pulls back to show the surroundings. Closing the camera returns you to your own run.

## Recording and adoption

1. [Session](../game/session.ts) samples a knot every eight physics steps and adds the finish pose. Each knot stores seconds, three local coordinates and the action mask. The recording also keeps the abilities used, charges collected and whether you took a shortcut.
2. The route must meet its objective. Some require all pickups, a par time, a switch or a cargo pickup. [Blood](../engine/core/src/production.blood) checks the start, finish, duration, sample count, finite coordinates, monotonic times and bounds on movement between samples. Validation is a consistency check for local play.
3. A first delivery creates a line. A faster run replaces the active trace when it improves by more than one millisecond and every assigned model supports its actions. Old waypoint orders are cleared because their sample indices belong to a different recording. The losing trace stays as an alternative.
4. [Compatibility](../game/automation/network.ts) combines the district unlock with the courier's action mask. The memory upgrade lets existing models use advanced recordings. A paused or incompatible assignment earns zero.

| Model        | Best use                                                             |
| ------------ | -------------------------------------------------------------------- |
| Runner       | Short trips under six seconds give 25% more payload.                 |
| Climber      | Finish six metres or more above the launch point for 80% extra.      |
| Jumper       | A recorded shortcut doubles the payload.                             |
| Glider       | Routes with at least ten blocks give 80% extra.                      |
| Hauler       | Four base loads and a further 70% on Matter routes.                  |
| Synchronizer | Adds a line-wide bonus proportional to the square root of its count. |
| Architect    | Gains 25% payload per installed structure on its route.              |
| Quantum      | Covers advanced actions and has a 0.1 second base recall.            |

## Use the 3D editor

Open a recorded line in Network and select **3D editor**. Orbit the scene, choose a waypoint and move the point in small steps. A nudge shifts the surrounding samples with a cosine falloff. The start and end stay fixed. Validation rejects changes that break movement bounds, enter a wall or fall below the editing floor.

Each waypoint can hold one order. Up to 12 orders can be stored per line. The schedule is rebuilt from the recording whenever an order changes, so editing a value back and forth does not accumulate time drift. The order value `n` ranges from 0.25 to 5.

| Order    | Effect on the schedule                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Hold     | Wait `n` seconds of route time. Use this to space out arrivals.                                                                            |
| Boost    | Multiply speed by `1 + 0.23n` for about 1.45 seconds of recorded time. Multiply carrying capacity by `1 − n(0.07 − 0.007 × planner rank)`. |
| Collect  | Stop for `0.43n` seconds and multiply payload by `1 + 0.145n`.                                                                             |
| Transfer | Stop for `0.24n` seconds. A configured outgoing share multiplies payload by `1 + 0.09n`.                                                   |

Stops participate in the model's speed scaling. The [schedule builder](../game/automation/editor.ts) inserts repeated poses for stops. Both visible motion and the production denominator use the edited schedule.

## Set a transfer

Choose a different recorded line in **Transfers**. Pick the share to send, up to 90%, and an optional destination balance cap. The destination must be active. The cap compares against its native currency. Set the cap to zero for continuous transfers.

Suppose an Energy line makes 100/s and sends 30% to a Matter station below its cap. It keeps 70 Energy/s and produces 25.5 Matter/s after the 85% conversion. When the cap is met, the unsent share stays home. A separate resource priority can convert the remainder to a different currency at 68% efficiency. Infrastructure side outputs are computed separately.

Each line has one outgoing connection and can accept many incoming ones. Transfers deposit straight into the wallet, so the recipient cannot forward the same load a second time. The editor and save importer reject self-links, absent destinations and directed cycles. Active lines under par synchronize in pairs or larger groups. The Ember chamber discovery removes the par requirement.

## Simulation cost

[Network calculation](../game/automation/network.ts) evaluates line and model groups. Blood computes the cycle and rate. The wallet uses the sum of these rates, including fractional trips. Moving the camera never adds to or subtracts from the fleet.

- Nearby models use the detailed meshes and interpolated poses. Distant models use simplified meshes and lower update rates.
- Position is computed from a phase in the shared cycle. A binary search samples the recording. The recall uses a separate return arc.
- Large groups draw a bounded sample. The inspection camera substitutes the selected courier into this sample.
- Remote lines have no dependence on the draw list. Earnings continue from the same rate calculation during play, in menus and over eligible offline intervals.

Run `npm test` after changing model behavior. Use `npm run benchmark` with a local development server to compare an empty route with 16,000 assignments. See [verification](verification.md) for the stress scenarios.
