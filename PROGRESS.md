# Progress

**Last updated:** 31 December 2026
**Current phase:** Phase 1, not started. Planning is finished.

## Status

| Part | State |
|---|---|
| Planning and spec | Done |
| Design: home and settings | First version done, waiting for feedback |
| Design: gameplay screen | Placeholder only |
| **Phase 1: The table** | |
| 1A. Physics | Not started |
| 1B. Playing a shot | Not started |
| Feel test checkpoint | Not started |
| 1C. A real game | Not started |
| **Phase 2: The opponents and the pool hall** | Not started |
| **Phase 3: The party** | Not started |
| **Phase 4: Polish** | Not started |

The full checklist for each part is in [SPEC.md, section 19](SPEC.md#19-build-phases).

## Next

1. Set up the project: TypeScript, workspaces, and test tools. `pnpm` is not installed on the current machine yet.
2. Build the physics package (1A) with the tests in SPEC section 4.10.
3. Put one 9 ft table on screen and make the first shot playable.

## Known problems and open checks

- Snooker rules in the spec are from general knowledge. Check them against the current WPBSA rulebook before coding them.
- Pocket dimensions came from a search summary. Confirm them before modelling the pockets.
- The name Rackhouse has not had a trademark or domain check.

## Log

### 31 December 2026
- Wrote SPEC.md: three build phases and a polish phase.
- Chose the name Rackhouse.
- Added AGENTS.md, PROGRESS.md and README.md.
- **Tested:** links and tables inside SPEC.md. There is no game code to test yet.
- Designed the home and settings screens for desktop, tablet and phone. See [design/](design/README.md).
- Changed the spec so players can aim and shoot from all six views, and described the shooting animation in detail.
- Added movement to the design: lamps switching on, rolling barrels, chalk dust on taps, moving panels and controls, with a pause button and reduced-motion support.
- **Tested the design:** 32 checks of buttons, switches, sliders and links, 32 checks of movement, and 19 layouts from 320 to 1920 px wide. All pass in Chromium. Animation holds 60 frames per second on an idle machine. It fell to 20–30 while the machine was busy and drawing without a graphics card. Not tested in Safari or Firefox, or on a real phone.
