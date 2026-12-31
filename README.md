# Rackhouse

A realistic pool and snooker game that opens in any browser, made for playing with friends. Free, no account, no purchases.

![Aiming in the Corner Bar](docs/pictures/aim.jpg)

| | |
|---|---|
| ![An opponent on the shot](docs/pictures/opponent.jpg) | ![Snooker](docs/pictures/snooker.jpg) |
| ![The Fun Table](docs/pictures/fun.jpg) | ![The sandbox on a phone](docs/pictures/sandbox-phone.jpg) |

## What works today

- **Real physics of our own.** Sliding, rolling, spin, squirt, throw, jumps, curves, chalk and miscues. Soft shots can hang on the lip, and hard ones can rattle and come back out. Every device gets exactly the same result
- **Seven games** with a proper referee: 8-ball, 9-ball, 10-ball, straight pool, snooker, cutthroat and killer, by official or house rules
- **Friends:** a party by link, code or QR, for up to 8 people, one against one or in teams, with computer players in empty seats
- **Computer opponents:** five levels and six personalities who walk round the table, get down on the shot and make human mistakes
- **Six views,** all of which you can aim and shoot from
- **Six rooms,** three pieces of music, slow-motion replays, and video or photo export
- **Practice:** a free sandbox, 7 courses of lessons, 20 drills, 20 trick shots, and a Fun Table with 27 pieces such as bridges, slides, loops and windmills
- **Guidelines from the real physics.** They show where the balls will go at the power and spin you have set
- **8-ball your way.** To play without calling every shot: Play, More options, Rules, House. Then only the 8 is called
- **Keyboard shortcuts** along the bottom of the screen, which you can change in Settings
- **Any device:** picture quality is chosen to suit it and can always be changed. Phones are played sideways, and do not download the people unless you turn them on
- **No connection needed** after the first visit, except for parties

What is not done yet is listed in [PROGRESS.md](PROGRESS.md).

## Run it

You need [Node.js](https://nodejs.org) 24 or newer and [pnpm](https://pnpm.io).

```powershell
pnpm install
```

```powershell
pnpm build
```

```powershell
pnpm start
```

Open <http://localhost:8787>. Phones on the same Wi-Fi can use the network address it prints. To play through a tunnel or put it on Cloudflare, see [DEPLOY.md](DEPLOY.md). Invite links always match the address you opened.

To work on it, run `pnpm dev`, which starts the game at <http://localhost:5173> and the party server behind it.

## Test it

| Command | What it checks |
|---|---|
| `pnpm typecheck` | Types |
| `pnpm test` | Physics, rules, lessons, Fun Table, the party server, and the Cloudflare version in Cloudflare's own runtime. First run `pnpm build` |
| `pnpm test:e2e` | The built game in real browsers: desktop, phone and tablet, two players online, offline, accessibility, and identical shots in Chromium, Firefox and WebKit. First run `pnpm build` and `pnpm exec playwright install` |
| `node tools/perf.ts` | Frame rate and drawing work against the budgets |
| `bash tools/ladder.sh 1000` | 5,000 racks of computer against computer, to check the levels |

## How it is laid out

| Folder | Contents |
|---|---|
| `packages/physics` | The simulation. No dependencies |
| `packages/rules` | The referee and all seven games |
| `packages/ai` | Computer players |
| `packages/content` | Lessons, drills, trick shots and Fun Tables |
| `apps/web` | The game |
| `apps/server` | Parties, and a small server for your own computer |
| `apps/worker` | The same parties on Cloudflare |
| `assets/blender` | Scripts that make the rooms, people and controls |
| `tools` | Tournaments, speed check, music |

## Documents

| File | Contents |
|---|---|
| [DECISIONS.md](DECISIONS.md) | Choices made while building, and what is waiting for the owner |
| [PROGRESS.md](PROGRESS.md) | What is done, what is not, and what was tested |
| [SPEC.md](SPEC.md) | The full design |
| [DEPLOY.md](DEPLOY.md) | Putting it online |
| [assets/LICENSES.md](assets/LICENSES.md) | Where everything comes from |
| [AGENTS.md](AGENTS.md) | Rules for anyone, or any AI, working on this |
| [design/](design/README.md) | The approved screen designs |
