# Crown & Cove release audit

**13 December 2026** · **v1.0.0** · Local production build

The browser build passed the checks below. This review covers the single-player game, its editor, local storage and the files selected for the first GitHub upload. It does not certify a hosting environment or multiplayer capacity.

## Method

ECC coordinated the implementation, code review, security review and verification. The gstack QA-only browser could load the page but could not create a WebGL 2 context. It exercised the startup warning and retry screen. Playwright drove the playable journeys in isolated Chrome 159 profiles with WebGL enabled. The gstack review checklist and a snapshot taken before the changes informed the source review. This is the first Git commit, so there was no earlier Git branch to compare against.

## Checks

| Area | Evidence and result |
| --- | --- |
| Clean installation | A fresh checkout of the staged files passed `npm ci`, `npm test` and `npm run build` with Node 25.2.1 and npm 11.6.2. Its output matched the local production build byte for byte. |
| Engine, models and seeds | All 20 tests passed with zero skips. The rebuilt WebAssembly produced identical height, paint and tree buffers on seven comparison seeds, including 2471. |
| Editor | `test:browser` and `test:editor` passed. Covered startup, missing model handling, editing, history, placement, keyboard control, weather, time, audio and camera movement. |
| Saves | `test:saves` passed. Covered an untouched map, duplicate seeds, cancellation, switching islands, deletion, corrupted data, a full storage error, recovery and conflicts between tabs. A restored edited island matched its saved record exactly. |
| Simulation | `test:living` and `test:coast` passed. Covered tides, springs, erosion, regrowth, settlements, older saves, Summer defaults and close-up views. |
| Layout | The expanded checks covered 32 viewport sizes. Five additional landscape and portrait checks exercised the seed preview and saved-island list. Chrome emulation was used for phone layouts. |
| Accessibility | No automated axe findings in the tested loading, editor, settings, preview, saved-island or confirmation screens. Checked keyboard navigation, focus, reduced motion, reduced transparency and forced colours. A screen-reader user study was outside this pass. |
| Dependencies and privacy | `npm audit` returned zero known advisories. Gitleaks found no secrets in the selected files. Local file paths were removed from editable art and preview metadata. The new Blender exports matched both game model files byte for byte. |

## Findings addressed

- Smooth previously averaged neighbours and left a slope intact. The new brush samples the first valid point once, uses the original surface throughout the stroke and blends only the rim at full strength. Undo restores the entire stroke.
- New Island previously replaced the only save. Save now writes a separate numbered copy. The thumbnail and full record commit together in IndexedDB. The editor validates the selected record before switching, checks for newer work in another tab and asks before replacing the autosave or deleting a copy.
- Two copies of the same seed could look identical when saved within a minute. Each row and confirmation now includes a unique copy number. A damaged thumbnail no longer prevents healthy copies from appearing.
- Previewing a seed now uses a separate WebAssembly instance, so shuffling or cancelling leaves the current island and undo history alone.
- The new header uses the space above the tools on phones. A desktop-only spacing assertion incorrectly flagged this arrangement. The updated test requires separation from the logo, accessible hit targets and no overlap with the tool strip. It retains the desktop spacing check.

## Terrain selection

The [offline selection script](engine/select-seeds.mjs) screened 2,048 deterministic samples. Of those, 269 met the minimum terrain and placement checks. The final 64 are split equally between village sites, broad beaches, dense woodland and high peaks.

| Mean per island | Full sample | Selected suggestions |
| --- | ---: | ---: |
| Non-overlapping village sites on a 7 m test grid | 9.30 | 11.95 |
| Gentle shoreline area, approximate m² | 123.48 | 144.84 |
| Trees before editing | 314.48 | 363.58 |

These measurements describe the generated terrain at its default water level. Raising the tide, sculpting land or adding structures can change the usable space.

## Limits and follow-up

- The desktop Chrome run measured 59 animation callbacks per second at idle and 60 while raising land at 1440 × 900. This short sample measures callback cadence. It does not establish sustained GPU frame rate or performance on other devices.
- The Three.js chunk is 542.96 kB minified and 136.57 kB gzipped. Vite reports a size warning. The application loads the scene before play. Test cold starts on slower hardware before changing the loading strategy.
- Clearing site data or changing browsers, profiles or origins makes local saves unavailable. There is no cloud sync. Touch-only terrain editing and physical phones were not tested. A mouse and keyboard are recommended.
- The checks cover the release files, browser behaviour and known dependency advisories. They do not constitute a penetration test. Check caching, MIME types, security headers and traffic capacity on any future public host.

[Return to the project](README.md)
