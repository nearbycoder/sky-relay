# Art and sound

Sky Relay uses a custom vector wordmark and original character, environment and object models authored in Blood. The supporting cover illustration in `public/art/sky-relay.webp` was generated with the built-in imagegen tool. Here is the generation prompt.

> Use case: stylized-concept. Original game key art for a premium joyful action adventure 3D platformer. Cinematic wide 16:9 landscape full-bleed illustration to go behind website UI. Artwork ONLY, no lettering, no logo, no watermark, no interface.
>
> An exhilarating leap high in the sky. On the RIGHT half of the frame, huge in foreground, one very appealing original small athletic delivery android in a powerful mid-air running leap toward the viewer and slightly toward the left, with one chunky boot foreshortened forwards, opposite fist thrust forward, rear arm back. Clear entire silhouette. Highly intentional distinctive design: an oversized clean ivory-white rounded squarish motorcycle-helmet head with a glossy very dark midnight navy glass face screen, two simple glowing turquoise tall oval digital eyes, bright marigold-orange earcaps, a pair of short fin-like swept back antennae, white enamel armor on navy exposed technical ball joints, golden yellow orange shoulder shell and chunky rocket sneakers, a very long vivid vermilion orange cloth scarf streaming dramatically out toward the right edge. Bold angular shapes, a few industrial decals and seams. A little hovering yellow courier drone sidekick, small box with a dark face visor and two cyan dot eyes and little wings, darts after them at the far right. Three small glowing golden diamond energy pickups trace an arc across the air below. Blue-white electric jet streaks behind boots, sparks, tiny flecks of sunlit grass and bits of confetti-like colored debris blowing through air show speed. The robot's head around x=69%, y=33%, its whole body extends from y=17% to y=82%. The robot is the unmistakable focus against the clear light sky.
>
> Below and behind: epic endless floating archipelago of dramatic vertical basalt rock mesas with lush chartreuse grassy tops, waterfalls trailing into fluffy white cloud oceans far below. Elegant monumental futuristic off-white industrial cylinder towers with orange rim stripes and spinning wind turbines, immense segmented tech ring in the middle distance, suspended catwalks, distant towering blue-green mountain silhouettes. Sunlit grassy cliff launching ledge in lower right corner with small bright yellow flowers. Saturated azure blue sky, beautiful painterly swoops of huge bright cream cumulus clouds, glowing sunny rim light catching the android. Strong sense of wind, air, freedom, optimistic adventure. Bold graphic shape language. A very high-end polished stylized animated feature film poster, rich painterly digital concept art with cel-shaded planes and crisp contours, a beautiful blend of 3D volume and 2D hand-painted brushwork, striking deep cool blue shadows, colorful warm yellow and bright cyan accents, dynamic diagonal perspective with cinematic depth. Designed composition: keep the LEFT 40% simpler and quiet for future overlay type with receding deep blue sky and atmospheric shadowed teal cliff forms falling into a rich dark blue at the lower left, no characters there. Continuous landscape edge to edge, no artificial split or border. No words, no text, no UI or graphics.

## Score

Original, instrumental music made with Sound. Each cue has a short overlap at its loop boundary and crossfades as the courier network grows.

### drift

Entirely original instrumental video game soundtrack, wide stereo, seamless looping 96 bpm 4/4 in D major. Gorgeous ambient electronica for exploring a lost futuristic archipelago of sunlit wind turbines high above the clouds. A quiet, hopeful, breezy feeling of soaring. Airy analog synth pads softly swelling, delicate glassy plucked electric keys, sparse pentatonic bell answers, muted warm bass. A memorable, understated, gently syncopated melodic phrase with breathing space. Very minimal, no drums. Subtle air and machine hum. No vocals or speech. Stays at an even level throughout, drifts back to opening harmony at the end for a smooth loop. Clean polished sound.

### flow

Instrumental only, original video game soundtrack. Buoyant 112 bpm electronic groove, a sunny wind-swept futuristic sky factory in motion. Warm rounded synth bass, tinkling chopped marimba-like keys, short spacious call-and-response motifs, delicate fluttering arps, soft syncopated breakbeat with tight mechanical snare and a deep kick, airy synth pads. Joyful, inventive and gentle but propulsive, polished headphone mix. Start with the beat, keep even tempo, comforting background for continuous play with a smooth looping end, no big buildup, no vocals or samples.

### bloom

A completely original, wordless instrumental game theme in a soaring progressive electronic style, 128 bpm confident and uplifting. Racing a robot courier through enormous glowing machinery and portal rings suspended in the evening sky. Warm open wide dreamy synth chords over playful fluid synth plucks, confident pulsing bass groove and crisp steady electronic drums, climactic sparkling bells weave through. Clean polished stereo, small melodic variations every eight bars, upbeat sense of momentum, suitable for looping, steady levels from beginning to end. No vocals or speech.

## Interface research

OpenGame screen references used to study interface hierarchy and readable maps. No reference artwork or models are distributed in the game.

- [Condensate Runner · Hud](https://opengame.io/gui?set=condensate-runner&screen=hud)
- [Condensate Runner · Condensate Runner](https://opengame.io/gui?set=condensate-runner&screen=condensate-runner)
- [Archive Levitation Exchange · Telekinetic Abilities Grid](https://opengame.io/gui?set=archive-levitation-exchange&screen=telekinetic-abilities-grid)
- [Railflip Rush · Coastal Rail World Map](https://opengame.io/gui?set=railflip-rush&screen=coastal-rail-world-map)

For the expedition tools I also studied OpenGame’s [district logistics](https://opengame.io/gui?set=alpine-outpost&screen=district-distribution-logistics-and-supply-table), [settings navigation](https://opengame.io/gui?set=sundial-reef-loop-nine&screen=tangerine-stripe-options-menu), [mode cards](https://opengame.io/gui?set=payload-corner-hold&screen=play-mode-select) and [save slots](https://opengame.io/gui?set=fox-shrine-switch&screen=save-data-ledger). The game draws its own spatial points and panels on top of the actual running scene.

The wind farm’s spillway hides a workshop. Look for a violet light and follow the stepping stones. Amber pickups, cyan travel cues and lilac relics keep separate meanings in all eight districts.

Controller and touch work drew on the readable silhouettes in [Saltwind Passage’s controller guide](https://opengame.io/gui?set=saltwind-passage&screen=crimson-line-art-controller-map), the placement of circular ability controls in [Coral Court Goal](https://opengame.io/gui?set=coral-court-goal&screen=sunlit-5v5-coastal-stadium-bottom-lane-teamfight-moba-gameplay-hud) and the contextual gliding controls in [Riverbank Elemental Swap](https://opengame.io/gui?set=riverbank-elemental-swap&screen=contextual-curved-stamina-glider-and-co-op-boss-hud).

The [Kelp Forest options panel](https://opengame.io/gui?set=kelp-forest-oxygen-run&screen=holographic-options-panel) informed the separate highlights for a focused option and an already selected option. The same custom combobox implementation serves the community board and every in-game chooser.

I used the [Autumn Ridge completion HUD](https://opengame.io/gui?set=autumn-ridge-reclamation&screen=bunker-quest-complete-banner-and-co-op-team-hud) and the [Highland party quest banner](https://opengame.io/gui?set=highland-party-engagement&screen=quest-complete-banner) to study how rewards and mission messages share a screen. Sky Relay keeps the landing clear by placing its radio dispatches under the timer.

The [Payload Corner Hold replay HUD](https://opengame.io/gui?set=payload-corner-hold&screen=elimination-replay-hud) and [Apex Ledger telemetry](https://opengame.io/gui?set=apex-ledger&screen=telemetry) informed the live courier camera. Its lower strip shows a single delivery cycle and the return interval. The marker follows the actual sampled unit in the world.

The [Glacier Bloom display settings](https://opengame.io/gui?set=glacier-bloom&screen=faceted-canyon-graphics-settings-panel) informed the grouping of resolution and presentation controls. The 3D scene can scale independently of the menus.
