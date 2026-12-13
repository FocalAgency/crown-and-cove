# Crown & Cove

*Shape the land. Build a kingdom. Watch it come alive.*

A 3D island builder set on a fictional stretch of the Cornish coast in 1860. Cut a channel through the hills, level a terrace for a village and build a crossing to the next headland. Let the clock run to watch the tide turn and the settlement grow.

![Crown & Cove in Summer, with a waterfall, a lighthouse and a guarded castle connected to the main island by a stone bridge](docs/crown-and-cove.png)

*Seed 2471, the opening island. The game rendered this view in the browser.*

[Quick start](#quick-start) · [Island seeds](#island-seeds) · [Controls](#controls) · [Save your work](#save-your-work) · [Development](#development) · [Audit](AUDIT.md)

## Quick start

Use Node.js 22.12 or newer, npm and a desktop browser with WebGL 2. The repository includes the compiled terrain engine and 3D models.

```sh
git clone https://github.com/FocalAgency/crown-and-cove.git
cd crown-and-cove
npm ci
npm run dev -- --host 127.0.0.1 --port 5184
```

Open [the local editor](http://127.0.0.1:5184/) and choose **Start creating**. While the landscape loads, a chart traces the island’s actual shoreline. The editor opens once the terrain, models, textures, shaders and first frame are ready.

For a production build, run the following commands and open [the preview](http://127.0.0.1:4186/).

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4186
```

Serve the entire `dist/` directory over HTTP or HTTPS. The game runs locally in the browser without an account, API keys or a game server.

## Island seeds

**New island** shows a map before you create anything. Shuffle through 64 suggestions or enter any whole number from 1 to 999999. Every fresh island starts in Summer.

| Seed | What to try |
| --- | --- |
| `2471` | Cross the guarded bridge to the castle. Follow the waterfall down to the western village. |
| `291752` | Lay out a settlement on the open ground and connect its fields with roads. |
| `507905` | Work around dense woods and look for deer at the forest edge. |
| `218116` | Build a pier along a broad beach and watch the tide come in. |
| `189945` | Add a spring in the high peaks and trace the river to the sea. |

The [selection script](engine/select-seeds.mjs) runs the actual terrain engine and building checks over 2,048 candidates. It checks both banks for space, tests bridge crossings and measures gentle shoreline, woodland and mountain relief. The editor draws from the shortlist without running that search during play.

## Controls

| Action | Mouse or keyboard |
| --- | --- |
| Shape the terrain | Pick a tool on the left and drag. Keys **1–6** select Raise, Lower, Smooth, Sand, Water and Trees. |
| Level a terrace | Press **3** and start on the height you want. At full strength, Smooth cuts and fills to that height for the entire drag and softens the edges. |
| Adjust a tool | Select it to see its settings. Use **[** and **]** for brush size, **E** to erase trees and **Esc** to close a panel. |
| Build | Press **7**. Click for buildings, drag to orient them, or drag a route for roads, piers and bridges. |
| Look around | Right-drag or use the arrow keys to orbit. Scroll to zoom. Press **R** to reset the camera. |
| Edit with keys | Focus the canvas, move with **W A S D** and hold **Space** to apply the brush. |
| Undo or redo | **Ctrl/⌘ + Z** or **Ctrl/⌘ + Shift + Z**. A whole brush stroke counts as one edit. |
| Save a copy | Click **Save** or press **Ctrl/⌘ + S**. Open the adjacent folder for **Saved islands**. |
| Show shortcuts | Press **?**. |

Open the weather menu in the upper right for the clock, seasons, sound, tides and rivers. Try **Rivers & tides → Add spring** on a ridge. The drainage solver follows the slope, fills hollows and recalculates after each edit. **Erode bed** cuts a channel along the watercourse.

At normal speed a day lasts two minutes. Seasons change every third midnight. Villages expand, farms mature and woodland spreads outside winter. Reduced motion starts the clock paused. Sound is opt-in.

## Save your work

- **Continue island** restores the active autosave, including terrain edits, structures, springs, weather and season.
- **Save** creates a separate numbered copy with a map and timestamp. **New island** and **Open island** replace the current autosave. Your saved copies stay in the folder until you delete them or clear browser storage.
- A seed recreates the original landscape. Save a copy to keep what you built. Undo history lasts for the session and holds up to 32 edits.
- Saves live in the current browser profile and site origin. Different ports, hosts and devices have separate storage. Switching between the development server and the production preview changes which saves you see.

## Development

| Area | Implementation |
| --- | --- |
| Landscape | [C++ terrain engine](engine/terrain.cpp) compiled to WebAssembly. A shared 321 × 321 grid drives sculpting, rendering and picking. |
| Rivers and tides | [Drainage solver](engine/hydro.h) and [simulation](src/simulation.ts) |
| Rendering | [Three.js scene](src/view.ts), [water and terrain shaders](src/shaders.ts) and [weather](src/weather.ts) |
| Island storage | [World state](src/world.ts) preserves the original `tidelands.v1` autosave. [IndexedDB](src/library.ts) stores explicit copies and previews. |
| Art | [Coastal models](art/Headlands.png) and [people and wildlife](art/Islanders.png) built in Blender. [Design references](docs/design.md) |

### Rebuild assets

These steps are optional for playing. Back up hand edits first. The generators replace the corresponding compiled files and Blender scenes.

| Command | Requirements and output |
| --- | --- |
| `npm run engine` | Zig as a C++ cross-compiler. Set `ZIG` to the executable if needed. Builds `src/terrain.wasm`. |
| `node engine/select-seeds.mjs` | Prints the selection metrics and ranked seed groups for [the shortlist](src/seeds.ts). |
| `npm run models` | C++17 and Blender 5.2. Builds [Headlands.blend](art/Headlands.blend) and `src/island.glb`. |
| `npm run cast` | Blender 5.2. Builds [Islanders.blend](art/Islanders.blend) and `src/cast.glb`. |

Set `CXX` or `BLENDER` to override executable paths. Append `-- --render` to either model command to regenerate its studio preview. The earlier cinematic source remains archived in `src/` and is excluded from the game bundle.

### Verification

```sh
npm test
npm run build
npm run test:browser
npm run test:editor
npm run test:saves
npm run test:living
npm run test:coast
```

The Playwright suites serve the production build on local ports 4281, 4292, 4294, 4297 and 4298. They use isolated browser profiles. On macOS they detect installed Chrome. Elsewhere, install Chromium with `npx playwright install chromium` or set `CHROME_CHANNEL=chrome` to use installed Chrome.

See the [release audit](AUDIT.md) for test coverage, findings and known limitations.
