# Economy and progression

[Automation](automation.md) · [Simulation tests](../tests) · [Content roadmap](../ROADMAP.md)

## What to tune first

A fresh player should finish the opening delivery, buy Double jump for 24 Energy and a Runner for 18, and discover that a better route speeds up an existing investment. The [opening regression](../tests/core.test.ts) exercises both lines through the real controller. Try the sequence yourself before changing the hook. Check the spendable amount after a run with missed diamonds as well as a perfect run.

The first district teaches movement and courier deployment. Later gates check a combination of routes, lifetime production in the current journey and crew size. Players can spend as they go. An improvement to a route serves every courier assigned to that line.

## Units and storage

| Resource          | Sources and uses                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| Energy            | Hand deliveries, Runners, side output and power nodes. Funds the early suit and all courier deployment. |
| Flux              | Dedicated routes, discoveries and beating eligible par times. Funds more advanced movement.             |
| Matter            | Industrial routes, refineries and transfers. Funds most construction.                                   |
| Resonance         | Advanced routes and synchronized lines. Funds late movement and network improvements.                   |
| Singularity Cores | Ascension rewards. Buy persistent skills in the Prestige tree.                                          |

The five slots always follow the order above. Wallets, earnings, prices and rates are stored as base-10 logarithms. The sentinel `ZERO = −1e30` means zero units. A stored 0 means one unit. Most UI displays round to a small number of significant digits. The values below are written in ordinary units.

Use `Core.add` to sum amounts, `Core.subtract` to pay, and addition of logarithms for multiplication. The [Blood math](../engine/core/src/math.blood) works with the gap between exponents. Avoid converting a large balance back to a JavaScript number to test affordability. The [formatters](../engine/core.ts) operate on the stored value.

## Hand deliveries

For route payout `P`, pickup count `C`, collection rank `S`, time `T` and par time `A`, [Session.finishRun](../game/session.ts) and [relay_reward](../engine/core/src/production.blood) calculate

```text
picked up = P × C × (0.12 + 0.03 × S)
speed     = 1 + 0.4 × clamp(A / max(0.2, T) − 1, 0, 1.5)
reward    = (P + picked up) × speed × manual multiplier × currency multiplier
```

The speed bonus caps at 60%. Critical deliveries double on a deterministic interval. Non-Energy routes also pay 43% as Energy. Meeting par on a non-Flux route after Sunrise Steps adds 8.5% as Flux.

The [upgrade catalogue](../game/economy/upgrades.ts) sets base price, resource, prerequisite, district, growth and cap for each node. At rank `r` the next price is `base × growth^r`. The global multiplier contains `1.5^yield × 3^ascensions × 20^rekindlings × 2^legacy`. Hand deliveries add harvest and Pocket sun bonuses. Couriers use cargo, overflow and Starlight bonuses. Resource-specific ranks multiply both.

## Automation and construction

```text
pace              = model speed × (1 + 0.15 × drive rank)
period            = max(0.1, edited seconds / max(0.05, pace) + recall)
base payload      = 0.34 × P × model load × specialization × order bonus
group output      = compatible active count × modified payload / period
```

The network adds the model group outputs before synchronization, transfers, conversions and side output. Standard recall starts at 1.3 seconds. See [the model and order tables](automation.md) for specialization and scheduling. A recording with a shorter period can still be less profitable if a Boost sacrifices too much payload.

- A single deployment costs `model base × 1.14^min(current fleet, 32) × 0.88^bulk`. The bulk quote sums the geometric portion and charges a flat marginal price above 32. Fleet size includes paused lines.
- Regular capacity starts at 12. Each Spare bay adds 12, the hangar skill adds 24 per rank, the warehouse skill adds 1,000 per rank, and a deployment station adds 40 per grade. Removing a station that would strand existing couriers is blocked.
- [Construction](../game/infrastructure.ts) quotes `blueprint price × 0.9^stock × 4^(grade − 1)`. Sockets separate traversal equipment from utility buildings. A new movement structure can make the route faster when you record a new trip.

## District gates

These are the [base gate values](../game/progression.ts). The delivery column counts **distinct recordings in the preceding district**. Express lowers the required count to a minimum of one. Permit multiplies the earnings target by 0.79 per rank. Minimalist waives the crew count.

| Destination      | Deliveries | Couriers |             Earnings |
| ---------------- | ---------: | -------: | -------------------: |
| Assembly Fields  |          3 |        1 |           240 Energy |
| Canopy Network   |          4 |        3 |           580 Matter |
| Reactor District |          4 |        6 |           3,200 Flux |
| Fractured Isles  |          4 |       15 |     28,000 Resonance |
| Gravity Works    |          5 |       40 |       580,000 Matter |
| Chrono Engine    |          5 |      120 |       4,500,000 Flux |
| The Singularity  |          6 |      300 | 67,000,000 Resonance |

The paths meet at shared stations. Each district contains ten routes and six forward crossings. Taking the other lane later provides extra recordings and access to its discoveries.

## Prestige and endgame

**Ascension** requires at least four districts and 100,000 Energy earned this journey. Blood awards the following base number of Cores.

```text
floor(1 + 0.8 × (log10(peak Energy earned) − 5)
        + districts − 4 + par records / 5 + sqrt(prior ascensions))
```

Prismatic core and First memory add to that result. The new journey retains Cores, Prestige ranks, workshop relics, observatories, medals, history and rekindlings. The world variant rotates. Archive can preserve the first recording with a small crew and cleared waypoint orders and transfers. Other persistent upgrades grant a new starting kit.

**Rekindling** requires a finished Campaign and at least `3 × (1 + prior rekindlings)` Ascensions. It carries permanent progress forward, grants starting equipment and multiplies output by a further 20. In Deep orbit the quota starts at 1,500/s and grows by 1.85 per crossing. Base automated payload scales by 1.64 per crossing. A hand delivery alone cannot unlock the next orbit without enough production.

## Timing and regression checks

During play the session accrues fractions of trips ten times per second. Balance thresholds are reconsidered every second. When reopening Campaign or Endless, offline production uses the saved rates and splits elapsed time at the next threshold. Offline storage starts at eight hours. After-hours ranks add two hours each, storage grades half an hour each and Deep pocket relics one hour each. Blood clamps the total to 72 hours and ignores negative elapsed time.

Run `npm run test:extended` after changing a cost, recipe or multiplier. Inspect [the campaign pilot](../tests/campaign.test.ts), the fastest and slowest routes in each district, and the reward for avoiding optional pickups. The automated pilot knows where to jump, purchases instantly and has no exploration time. Its completion time is a lower-bound scenario for balancing. Estimating player campaign length requires human sessions.
