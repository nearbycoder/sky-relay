# Pilot guide

[Play Sky Relay](https://nearbycoder.github.io/sky-relay/play/) · [Project home](../README.md)

## Your first loop

You arrive at Sunrise Steps in the Dormant Basin. Face the blue relay ring. Run forward, hold jump over each gap and release it as you descend. Collect the gold diamonds on the way. There is no penalty for missing a landing. You return to the current station.

Crossing the ring banks the delivery and records your movement. The fork and the next two paths are already in front of you. You can take either one, run back, or open Skyways to revisit a discovered station. The names on the map identify stretches of one continuous world.

1. Equip **Double jump** for 24 Energy using the delivery card or Upgrades.
2. Deploy a **Runner** for 18 Energy. The new courier follows your recording while you move on.
3. Choose **Try shortcut**. On the return trip to Sunrise Steps, head left and jump again near the apex to reach the launch pad. Beat your time to speed up the entire line. Look for the production change on the delivery card.
4. For a detour, run Sunrise Steps again. From the second platform after the station, double jump right and follow the stepping stones towards the waterfall. A violet light marks a hidden workshop. The upgrade inside survives a new Ascension.

A station can have a special goal. On cargo routes, take the package with you. On a switch route, touch the orange plate before using the ring. Look for the objective under the district name. Some crossings need an established network. The Skyways map lists the required deliveries, population and lifetime earnings. Spending resources does not lower earnings.

## Default controls

The interface follows the last active device. Press a gamepad button with the game focused to bring up the Xbox-style prompts. The camera follows behind Mica. Movement is relative to where you look.

| Action            | Keyboard and mouse     | Standard gamepad   | Touch                                              |
| ----------------- | ---------------------- | ------------------ | -------------------------------------------------- |
| Move              | W A S D                | Left stick         | Drag the stick or start in the lower movement area |
| Look              | Drag, or arrow keys    | Right stick        | Drag outside the stick and buttons                 |
| Zoom              | Wheel                  | Settings → Display | Pinch                                              |
| Center camera     | Z or middle click      | Click left stick   | Target button                                      |
| Jump, extra jumps | Space                  | A                  | Gold up arrow                                      |
| Sprint            | Hold Shift             | Hold LB            | Footprints or auto sprint                          |
| Dash              | E or right click       | B                  | Double chevron                                     |
| Grapple           | F facing a cyan anchor | X                  | Cable                                              |
| Slide or dive     | Q                      | RB                 | Down arrow                                         |
| Powered flight    | Hold V                 | Hold LT            | Hold wind                                          |
| Blink             | T                      | RT                 | Lightning                                          |
| Launch            | L                      | D-pad right        | Rocket                                             |
| Reverse gravity   | G                      | LB + D-pad right   | Globe                                              |
| Return to station | R                      | D-pad left         | Retry                                              |
| Upgrades          | U                      | Y                  | Upgrades                                           |
| Couriers          | C                      | D-pad up           | Bot                                                |
| Construction      | B                      | D-pad down         | Construction                                       |
| Skyways map       | M                      | View               | Map or location name                               |
| Network           | N                      | Click right stick  | Energy display or menu                             |
| Menu and settings | Escape                 | Menu               | Top-right menu                                     |
| Minimal HUD       | H                      | Settings → Play    | Settings → Play                                    |

Abilities appear as you unlock them. Hold jump for height, release early for a short hop. Glide by holding jump as you fall once you have Glide. The controller accepts a jump for 115 ms after leaving an edge and remembers a press made up to 140 ms before landing. Upgrades can extend both windows.

When the delivery card offers a rerun, D-pad left returns to the start of that recording. Otherwise it retries the current path. The visible prompt shows which is available.

## Menus, maps and editors

- **Keyboard and mouse.** Click buttons or use Tab, arrows and Enter. Custom dropdowns support typeahead, Home, End, arrow keys, Enter and Escape. Clicking outside dismisses an open list.
- **Gamepad.** Move through controls with the D-pad or left stick. A selects and B goes back. The bumpers change tabs or cycle items. Use left and right on adjustable values. Use the right stick to scroll. Trigger controls move between waypoints in the editor.
- **Touch.** Swipe scrollable panels and tab rows. Tap a waypoint in the 3D editor. Drag the open scene to orbit. The game keeps the stick and action buttons independent, so holding a direction while jumping or turning works.
- **Courier cam.** Open Couriers or Network and choose Courier cam on an active delivery. Switch routes or models if more than one is active. Use arrows, the slider or the triggers to pick a particular courier. Solo hides the others. Wide shows the surrounding line. Drag, scroll, pinch, or use the right stick to inspect the view. Close to return to your previous panel. Your pilot stays exactly where you left them.

In Settings, adjust field of view, camera distance, look speed, follow assistance, maximum running speed and motion effects. The Keys tab swaps conflicting assignments. The Gamepad tab adjusts drift compensation, look speed and optional rumble. The Touch tab mirrors the layout, resizes actions and offers automatic sprinting. Adaptive resolution is on by default. It reduces the size of the 3D image if the frame rate drops for several seconds, then restores it as performance improves. The performance overlay shows a percentage when the image is scaled down. For a slower GPU, start with Low. Changing the render backend requires a reload.

## Journeys, recovery and privacy

The game needs no account. Use **Menu → Saves** to change among eight slots, export a JSON file, import a copy or recover a prior snapshot. Export before clearing browser data, switching devices or using a private window. Storage is specific to the browser and site origin. A localhost save and a published-site save are separate.

- The game saves on changes, periodically and on page exit when possible. Reloading starts from a station. Validated recordings, discoveries and the economy persist. An unfinished jump is held while a panel is open and is not itself a saved route.
- Opening the same slot in a second tab gives it ownership. If the old tab warns about a conflict, export any changes you want to keep and reload. An unreadable slot is protected from normal writes.
- Campaign and Endless support offline production. The base reserve is eight hours. Improvements extend it to at most 72 hours. Timed challenges keep running while a menu is open.
- Where supported, link a new, empty file in a folder your provider synchronizes. The game mirrors saves during that session. Import the synchronized file on a second device. Keep one writer active and relink on a subsequent visit. There is no hosted account or automatic conflict merge.
- The public board is optional. Loading it contacts the GitHub API. Submitting prepares a public issue you review and publish yourself. Scores are self-reported and the board reads the latest 100 issues. Private play and local records do not post anything.
