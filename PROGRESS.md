# Progress

**Last updated:** 1 January 2027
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
| Spin | 60 shots match the formulas for a sliding ball on arrival, and draw and follow distances match within 5%. Left and right are exact mirror images. Also checked through Alt and the arrow keys in a browser |
| Players' poses | 48 random shots with both bodies, a third of them raised: no wrist bent over 70°, no elbow folded, both hands on the cue, the back hand 72 to 92% of the way along it, the cue clear of the body, and no fingers in the cloth or on the cue ball |
| Break, jump and massé | 48 whole strokes with both bodies, from the pull to standing up: both hands on the cue, the bridge stick or planted, the back hand past the middle of the cue, the cue above the cloth and clear of the head, shoulders and hips within 65°, wrists under 75°, no folded elbow, and no sudden jumps of the body |
| Contact with the table | 36 random shots with both bodies, all the way down and up again: legs and hips no more than 3 cm and fingers no more than 2.2 cm into its outline |
| Miscues | The cue goes to the side it was hit on, stays above the cloth, and there is only ever one cue |
| Opponents | Watched in a new window: they get down once, are down before the cue moves, and are in the picture |
| Guidelines | No line crosses a ball unexplained in 1,500 random aims. 200 random shots: every point of every line is within 1 mm of where the ball really goes |
| Cushions | 140 bounces agree within 1% with a separate, slower calculation. Hard shots come off shorter, running side opens the angle and check side closes it |
| Same result everywhere | 1,530 random shots are identical in Chromium, Firefox, WebKit and Node |
| Rules | Every foul, choice and way to win, plus whole random matches in all seven games |
| Lessons and tricks | All 51 set-ups have a recorded shot that works. All 200 drill set-ups can be done. All 10 Fun Table goals can be reached |
| Computer players | 8-ball on the current physics, with no errors. The weaker level won 28.5% (Rookie v Casual), 25.5% (Casual v Club), 26.0% (Club v Pro) and 35.7% (Pro v Master), against a target of 25 to 40%. Rookie beat Master in 4.5%, against 1 to 5%. 400 racks each, 200 for Rookie v Master, so each figure could be about 5 points out |
| Parties, Node server | Cheating, floods, dropped connections and restarts. 200 matches at once: typical answer 5 ms, 95% within 56 ms |
| Parties, Cloudflare | Joining, separate parties, rubbish input, tunnel addresses, a restart in mid-match, and a whole match against two Master players |
| Hands | At 72 random shots on both sizes of table, both hands were always on the cue or the bridge stick |
| In real browsers | Every view, every game, two people online, links, video, lessons, the builder, offline play and automatic accessibility checks |
| Speed, on basic Intel laptop graphics | 133 to 164 frames a second at 1280 × 720. One figure is over budget: The Rackhouse on Low draws 118,000 triangles against a target of 100,000. Going lower made the barrel ends look like pentagons |
| Download before you can play | 4.04 MB on Low, with the whole room, against a budget of 5 MB |

## Known problems

- Very far steep shots: the back hand can sit just past the middle of the cue, never nearer the tip than that.
- On Intel graphics at 1920 × 1080, High with people runs at about 83 frames a second while waiting and 58 while balls roll, by lowering sharpness by itself. The computer was busy with other programs at the time. The default setting there, Medium with simple people, reached 94 and 66. An RTX 3070 Ti reached 155 and 142.
- The full browser tests take about 13 minutes. All 88 that apply passed in one run on the final code, two at a time, and 2 were skipped because they are for another screen size. With three at a time on a computer short of memory, some gave up waiting for the table to load. The server's speed test also needs a quiet computer.
- Snooker's rules were written from general knowledge. They have not been checked against the current official rulebook.

## Log

### 1 January 2027
- **Saving a video works when the video chip is stuck.** A jammed MP4 recorder held up every other format started beside it. If nothing arrives, the game now stops them all and records in a format that needs no chip. That takes about ten seconds longer the first time.
- **Miscues can be seen.** The tip skids off the ball and the player flinches.
- **Far steep shots** are reached the way people do it: one thigh on the rail, the other foot on the floor, the shoulder turned in.
- **Nobody goes through the table any more.** Measured against the table's real outline, a thigh was inside the wood in 38 to 58% of the moments checked, and the back hand up to 13 cm in it on the way down. The last entry called this "a moment", which was wrong. Now legs and hips stay within 3 cm and fingers within 2.2 cm of its surface.
- Fixed a shoulder that flipped between two positions on every frame of a raised shot. It came in with the last update, because the test for standing still only looked at level shots. It now looks at raised ones too.
- **Smoother on Intel graphics.** While balls roll, 58 frames a second instead of 27 at High, measured one after the other on the same computer. Shadows are redrawn less often, hidden parts of the room are not painted, far balls are simpler, and sharpness settles in about a second and is remembered.
- **Opponents play again.** Since the movement update they bent down a little, stood up, and repeated that while the ball left on its own. My mistake: only your own player was tested. They now choose a shot, walk to it once, get down and stroke, and a test watches them do it in a window with nothing saved.
- **You can see them do it.** On their turn, Eye, Standing and Side used to look out from inside their body. The camera now watches from across the table.
- Friends in a party: a stroke waits up to two seconds for a figure that is still walking. Friends are also shown on the Simple setting, up to three.
- **No more white line straight through a ball.** Near a cushion the cue was tilted too steeply, up to 39° where 27° clears it, and after a break the guideline kept assuming break power. Together they showed the cue ball flying over the target. The tilt is now exact and break power is not carried over. Real jumps are drawn in orange with a message.
- **Break, jump and massé** have their own body movement.
- Above about 50° the stance itself was wrong, which the last entry here missed: the back hand came up to 73 cm off the cue. Steep shots now have their own stance.
- Also fixed: the cue went up to 17 cm through the table on steep shots, a hard pull drew the tip up to 13 cm behind the front hand, the head followed the cue on every stroke, and the body snapped back when getting up.

### 31 December 2026
- Wrote the spec, chose the name, and designed the home and settings screens.
- Built the physics, referee, computer players, 3D game and party server.
- Rebuilt the rooms as real 3D after pictures wrapped on rough shapes smeared as the camera moved.
- Added people whose hands are placed from the cue. Their bodies were first built back to front, which made every pose look wrong.
- Added lessons, drills, trick shots, the sandbox and the Fun Table.
- Added music, offline play, and browser tests. The tests found two faults that are now fixed: a very quick shot used the previous aim's cue height, and the replay studio could not play or film.
- Added changeable keys, a bridge stick for long reaches, reactions to good and bad shots, and fires, candles, a television and dust that move. All but the keys and reactions are off on Low.
- Saving a video could say it had worked when it had not. It now checks, and leaves a download button.
- Fixed faults found by playing it:
  - Players flickered, because each frame undid the last one's pose. Standing still now moves them less than 0.6 mm, where it was up to 8.6 mm.
  - Pressing K did nothing when the tip was already full. It now always chalks, with the chalk held in the fingertips. The first version bent the wrist backwards, and a test caught it.
  - Choosing Lag stopped the picture. Every option in the Play panel is now opened by a test.
  - Players had no skin or clothes textures in the built game, because the security rules blocked them.
  - A called pocket was judged against an older aim, so a good shot could be refused. The call now follows the shot actually played.
  - Half power was too soft for low spin to draw the ball back. The power curve is firmer in the middle. The spin physics was right and has not changed.
  - The picture could hitch in mid-shot when a cue first came into view, because its shadow was only then prepared.
  - The guideline assumed 42% power until the cue was pulled back. At 80% the cue ball then left about 17° away from the line. It now uses the power last used or pulled to, with a mark that shows it.
- Smoother play, at 1920 × 1080 on High with people. On an RTX 3070 Ti, rolling balls went from 38 to 159 frames a second. On Intel graphics, waiting to shoot went from 39 to 79, but rolling balls only reach 38.
- Alt and the arrow keys set spin.
- New cushions, worked out in small steps with the cloth rubbing at the same time. The old ones made check side too weak and hard shots come off too wide. They now agree within 1% with a separate, careful version of a published model.
- Cloth is about 15% slower, and a full-power shot runs 3.9 table lengths instead of 4.0.
- Fixed two old physics faults the new tests found: a ball rising past the point of a pocket jaw could stick to it, and a very hard straight shot could flicker in and out of the pocket. All lesson, trick and Fun Table demonstrations were found again on the new physics.
- Guidelines are drawn at the height of the balls' centres. Painted on the cloth, they looked up to 10 mm out from above. The longest one also shows where balls stop.
- From above, players are whole instead of a pair of arms, and no control covers a pocket.
- Zooming at the table moves the table only, not the buttons.
- Balls have a slightly worn surface with softer reflections.
- Rebuilt how players move:
  - Feet stay where they land. Players stand up before walking to another shot, and reach over the rail instead of through it.
  - The back hand stays near the end of the cue in every pose. Wrists and elbows have limits, and the cue stays clear of the body.
  - Off the cushion, the front hand rests on the rail. On raised shots it stands on its fingertips. The bridge stick is used only when leaning is not enough.
  - To chalk, they step back, stand up straight, hold the cue upright, chalk it, and get down again. Every camera shows it.
  - Players are never see-through. They used to fade when the camera came close, which looked like ghosts and left a hole in the cue.
- Made parties run on Cloudflare, with invite links that match whatever address is in use.
