# Pencil Kart

Pencil Kart runs as a standalone offline macOS game and as a browser game. You race from the driver’s seat on a pencil-drawn circuit. The Sketchbook lets you draw the track from above and the kart body as you see it from the seat. The Driver sheet lets you choose a racer and customize their racing name, suit and scarf. The Track sheet also imports a JPEG or PNG photo of a paper circuit or takes a still with the Mac’s camera. The Mac Sketchbook uses a mouse or trackpad. The browser edition also supports touch.

## Build and run

Run these commands from the project root on a Mac with the Xcode command-line tools installed.

```sh
./build.sh
codesign --verify --strict --verbose=2 "Pencil Kart.app"
open "$PWD/Pencil Kart.app"
```

`build.sh` compiles the Objective-C AppKit/WebKit host with `xcrun clang`, targets macOS 10.15, copies the local game assets, and ad-hoc signs the bundle. The game runs without a web server or package install. Edit **`Game/` and `Sources/`**. The build copies those files into `Pencil Kart.app`.

### Web version

`Website/dist` is the browser copy of the game. It mirrors `Game/` with web-only changes: `browser.js` adds touch driving pads, browser camera capture and audio unlock. When a change to `Game/` should also reach the web, make the same change in `Website/dist`. Every push to `main` that touches `Website/dist` publishes it to GitHub Pages through `.github/workflows/pages.yml`. To try it locally, run `python3 -m http.server -d Website/dist` and open http://localhost:8000.

After changing the game, quit the previous copy and open the rebuilt bundle to load the new resources. Closing the last game window quits the app. If someone says the game is missing, open the exact path above and check for a visible **Pencil Kart** window across the attached displays. On this Mac it has appeared on the external monitor.

The Pages workflow uploads the static web files directly. It also runs on changes to the workflow itself or by manual dispatch. The public Pages URL and the original private Sites URL are separate origins, with independent browser saves. See the [player guide](README.md) for both links and the mobile Safari compatibility note.

The web renderer caches cockpit layers, rival views and a tree sprite atlas, batches same-color drawing operations and displays the paper grain in CSS. It can lower the canvas scale to 0.75 pixels per CSS pixel during sustained slow frames. The web animation loop sleeps at the grid and during pause. Keep these web-specific paths when porting gameplay changes.

## Where to make changes

| File | Responsibility |
| --- | --- |
| `Sources/main.m` | AppKit window, menus, physical key codes, focus changes, and the `WKWebView` that loads bundled `Game/index.html`. Native input calls `window.pencilKart.key` and `suspend`. |
| `Game/index.html`, `Game/style.css` | Race HUD, results card, Sketchbook and paper styling. The HTML loads classic scripts in dependency order. |
| `Game/play.js` | App state, controls, setup loading, restart, HUD, and animation loop. Each frame advances `RobotRace.step` in ticks of at most 1/120 s, then updates sound and draws. |
| `Game/course.js` | Pine Hollow, spline sampling, nearest-road lookup, player steering and physics, wheel rotation, checkpoints and lap timing. |
| `Game/race.js`, `Game/robots.js` | Robot pace and lane choice, standings, finish times and stars live in `race.js`. Robot kart geometry and perspective drawing live in `robots.js`. |
| `Game/draw.js` | Canvas 2D perspective projection, scenery, road, minimap and cockpit. `createCockpitRenderer` draws both the race cockpit and the Sketchbook preview. |
| `Game/sketch.js`, `Game/editor.js` | Geometry validation, resampling and auto-correction live in `sketch.js`. Pointer input, drawing tools, draft state, preview and Undo live in `editor.js`. |
| `Game/import.js` | Local image decoding, pencil-line extraction and ordering the trace through crossings. |
| `Game/driver.js` | Driver roster, saved appearance validation, and the character portraits used in the Sketchbook and HUD. |
| `Game/sound.js` | Web Audio synthesis for engine load, tire scrub, grass rumble, bumper impacts, the lap bell and pitched road notes. Losing focus pauses an active race and fades the audio. |

## Racing and controls

**W / ↑** accelerates, **A/D or ←/→** steers, **S / ↓** brakes and then reverses. **E** or the item button uses a collected Turbo or Shield. Boxes refill each lap. **Space** pauses or resumes, **R** restarts, and **M** toggles sound. When changing shortcuts, check both the native key map and the JavaScript handler.

The player starts 19 m before the timing line, behind Bolt, Rivet and Cog. The race clock starts with driving input. The lap clock starts at the first forward line crossing. Three checkpoint gates and signed course progress distinguish a completed lap from reversing across the line. After three laps the result freezes and shows place, race time, best lap and on-road distance percentage. Stars are **1 for finishing + one per robot beaten + 1 for at least 90% of distance on the road**, up to five.

Each circuit has an optional green pit bay marked **P** on the minimap. Stop in the bay for two seconds to fit fresh tires and gain four seconds of stronger acceleration. Elsewhere, stopping for three seconds during a race shows **Keep going!**

Pip and the music pads are created in `RobotRace` on stock and custom circuits. Pip boards once per race and unlocks a passenger ticket at the finish. Each music pad sounds once per lap on a forward crossing. All three on one lap give at least 2.5 seconds of turbo while preserving the held item. Restart clears both discoveries.

Three grass landmarks are placed within the drivable verge, clear of the pit and other road branches. Each reacts once per race when the kart approaches on grass. `verge.js` draws their idle and revealed poses using the race clock.

## Sketchbook and saved data

- The logical sheet is **720 × 420** at **0.52 m per sheet unit**. A track stroke is an ordered array of `[x, y]` points. Its start sets the timing line and its order sets race direction. `validateLoop(raw)` accepts at-grade crossings and checks closure, size, bend radius and clearance between nearby stretches. It returns either a message and optional problem location, or a sampled circuit and preview route.
- Both Pine Hollow and custom loops use `makeCircuit`. World coordinates are `[x, z]` in metres. `track.point(s, offset)` samples a wrapped distance and lateral offset. `track.locate(x, z)` returns the nearest centerline point, distance along the course and distance from the road center. During a race, an optional third argument supplies the previous course distance to follow the drawn branch through a crossing. Imported and hand-drawn routes use the same validator.
- **Import paper track** opens a local JPEG or PNG. **Use camera** opens a native AVFoundation preview and passes one captured frame to the same importer. Click a trace dot to set the start, drag dots to reshape, reverse the direction, or trace over the photo by hand. **Use this trace** applies one undoable draft edit. Only the racing setup is saved.
- Auto-correct handles small closure gaps, tight bends and crowded stretches. It revalidates candidates before offering a raceable result. Applying a fix is one undoable edit. Auto-correct preserves clearance exemptions at crossings.
- Kart artwork is `{outline, fill, marks}` in cockpit coordinates. Each mark has `points` and `color`. The wheels turn and roll independently of the drawn body. The editor’s dashed line shows the bottom of the race view.
- **Race this setup** commits `{loop, design, driver}` to WebKit local storage under `pencilKart.sketchbook.v1`. A null loop selects Pine Hollow. Older saves use the default fox driver. **Back to race** discards draft edits. Mute uses `pencilKart.muted`. Session best and race progress are in memory. For save/restore testing, use a temporary app copy with a separate bundle identifier to keep the player’s own sketch intact.

## Verification

The project currently has no checked-in test runner. For a quick headless check, run this from the root with Node. It exercises the actual geometry and race code without touching saved data.

```sh
cat Game/course.js Game/sketch.js Game/race.js - <<'JS' | node
const assert = require('assert');
const loop = Array.from({length: 121}, (_, i) => {
  const a = 2 * Math.PI * i / 120;
  return [350 + 160 * Math.cos(a), 210 + 110 * Math.sin(a)];
});
const {track} = validateLoop(loop);
assert(track && !validateLoop(loop.slice(0, 60)).track);
const player = new Kart(track), race = new RobotRace(track);
player.keys.add('KeyW');
for (let i = 0; i < 120; i++) race.step(player, 1 / 120);
assert(player.speed > 0 && race.robots.length === 3);
assert(race.robots.every(robot => robot.speed > 0));
console.log('Custom track and race start passed');
JS
```

For changes to input, rendering or audio, exercise the Mac app as well. Check forward and reverse wheel motion, pause on focus loss, and mute/resume. For editor changes, try an open stroke, a crossing, a repairable bend and Undo. Race a valid custom loop with a drawn body and reopen it to check persistence. For race changes, finish three laps, verify the star breakdown, and use **Race again** to check that the whole field returns to the grid.
