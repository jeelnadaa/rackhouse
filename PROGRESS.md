# Progress

**Last updated:** 31 December 2026
**Now:** the game is built and playable, alone and with friends. It is ready to publish on Cloudflare but has not been published yet.

## Status

| Part | State |
|---|---|
| **Phase 1: The table** | |
| 1A. Physics | Done |
| 1B. Playing a shot | Done, except the items below |
| 1C. A real game | Done |
| Feel test with five people | **Not done.** Needs real people and phones |
| **Phase 2: The opponents and the pool hall** | |
| 2A. AI | Done |
| 2B. More ways to play | Done |
| 2C. Teaching and the Fun Table | Done |
| 2D. The hall | Done. The walk-around home screen was replaced by the approved barrel screen |
| **Phase 3: The party** | Done, except suggested lines between teammates |
| **Phase 4: Polish** | Started. Most of it needs real players and real devices |

The full checklist is in [SPEC.md, section 19](SPEC.md#19-build-phases).

## Not done yet

- **Publishing.** Needs the owner to sign in to Cloudflare. See [DEPLOY.md](DEPLOY.md)
- **Pockets and cushions that give** when a ball hits them, and balls rolling along the return
- **Suggested lines between teammates.** Pointing at the table works
- **A "report a problem" button**
- **Fun Tables live in a party.** They can be sent as a link

## Never tested

- A real phone or tablet. Phone and tablet *sizes*, with touch, were tested in a desktop browser
- Safari itself. Its engine, WebKit, was tested
- How the sounds and music sound. Only their loudness was measured
- Cloudflare itself. The same code was tested in Cloudflare's runtime on one computer
- Publishing straight from GitHub to Cloudflare

## What was tested

| Area | Result |
|---|---|
| Physics | Known results for rolling, stopping, angles, spin, cushions, jumps and pockets. Energy never rises and balls never overlap |
| Same result everywhere | 1,530 random shots are identical in Chromium, Firefox, WebKit and Node |
| Rules | Every foul, choice and way to win, plus whole random matches in all seven games |
| Lessons and tricks | All 51 set-ups have a recorded shot that works. All 200 drill set-ups can be done. All 10 Fun Table goals can be reached |
| Computer players | 8-ball, with no errors. The weaker level won 28.0% (Rookie v Casual), 27.3% (Casual v Club), 25.8% (Club v Pro) and 32.1% (Pro v Master), against a target of 25 to 40%. Rookie beat Master in 3.4%. 1,000 racks each, but only 500 for Rookie v Master. Casual v Club and above were played just before Rookie's last adjustment, which does not affect them |
| Parties, Node server | Cheating, floods, dropped connections and restarts. 200 matches at once: typical answer 5 ms, 95% within 56 ms |
| Parties, Cloudflare | Joining, separate parties, rubbish input, tunnel addresses, a restart in mid-match, and a whole match against two Master players |
| Hands | At 72 random shots on both sizes of table, both hands were always on the cue or the bridge stick |
| In real browsers | Every view, every game, two people online, links, video, lessons, the builder, offline play and automatic accessibility checks |
| Speed, on basic Intel laptop graphics | 133 to 164 frames a second at 1280 × 720. One figure is over budget: The Rackhouse on Low draws 118,000 triangles against a target of 100,000. Going lower made the barrel ends look like pentagons |
| Download before you can play | 4.04 MB on Low, with the whole room, against a budget of 5 MB |

## Known problems

- The full browser tests take about five minutes. All 51 passed in one run on the final code. Run them when the computer is not busy.
- Saving a video needs the graphics chip to itself. On a very busy computer it can fail, and the game then says so.
- Snooker's rules were written from general knowledge. They have not been checked against the current official rulebook.

## Log

### 31 December 2026
- Wrote the spec, chose the name, and designed the home and settings screens.
- Built the physics, referee, computer players, 3D game and party server.
- Rebuilt the rooms as real 3D after pictures wrapped on rough shapes smeared as the camera moved.
- Added people whose hands are placed from the cue. Their bodies were first built back to front, which made every pose look wrong.
- Added lessons, drills, trick shots, the sandbox and the Fun Table.
- Added music, offline play, and browser tests. The tests found two faults that are now fixed: a very quick shot used the previous aim's cue height, and the replay studio could not play or film.
- Added changeable keys, a bridge stick for long reaches, reactions to good and bad shots, and fires, candles, a television and dust that move. All but the keys and reactions are off on Low.
- Saving a video could say it had worked when it had not. It now checks, and leaves a download button.
- Made parties run on Cloudflare, with invite links that match whatever address is in use.
