# Assets and licences

Everything in the game was made for it, or is free to use. Nothing comes from the site used as a visual reference.

| What | Where in the repository | From | Licence |
|---|---|---|---|
| Rooms, tables, cues, balls, chalk | `assets/blender`, `apps/web/public/rooms`, `hud`, `home` | Made here, in Blender | Ours |
| Wood, brick, stone, carpet, leather, plaster and cloth surfaces | `apps/web/public/mats`, `tex` | [ambientCG](https://ambientcg.com) | CC0 |
| People: bodies, skins, hair, clothes, shoes | `apps/web/public/people` | [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), posed and coloured here | CC0 |
| Music | `apps/web/public/music` | Written and played by `tools/audio/music.py` | Ours |
| Sounds | made as you play by `apps/web/src/game/audio.ts` | Made here | Ours |
| Big Shoulders Stencil | `apps/web/public/fonts` | Patric King, Google Fonts | SIL Open Font License 1.1 |
| Instrument Sans | `apps/web/public/fonts` | Rodrigo Fuenzalida, Instrument, Google Fonts | SIL Open Font License 1.1 |

MPFB, the Blender add-on that builds the people, is GPL. It is a tool only, and none of its code is in this repository. The models it exports are CC0.

## Code

| Library | Licence |
|---|---|
| Three.js | MIT |
| React | MIT |
| ws | MIT |
| qrcode-generator | MIT |
| Vite, Vitest, TypeScript, Playwright, gltf-transform, axe-core (development only) | MIT, MIT, Apache 2.0, Apache 2.0, MIT, MPL 2.0 |
