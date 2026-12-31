# RACKHOUSE: Game Specification

*A realistic pool hall that opens in any browser.*

| | |
|---|---|
| Status | Built, 31 December 2026. Boxes in section 19 are ticked where the item is built and tested |
| Platform | Website: phone, tablet, laptop, desktop. No install needed |
| Phases | 3 build phases, then 1 polish phase |
| Name | **Rackhouse**, chosen (see [Appendix A](#appendix-a-name)) |
| Look reference | [playpoolwith.me](https://playpoolwith.me/) ("Nightcap"): same style, more realistic, better looking ([9.1](#91-visual-reference)). **Not** a physics reference |

**How to read the numbers.** Values marked **[S]** come from a source in [Appendix C](#appendix-c-sources). Values marked **[T]** are starting points to tune by playing. Everything else is a design decision.

## Contents

1. [What we are building](#1-what-we-are-building)
2. [Scope](#2-scope)
3. [Screens and flow](#3-screens-and-flow)
4. [Physics](#4-physics)
5. [Tables, balls and equipment](#5-tables-balls-and-equipment)
6. [Shot controls](#6-shot-controls)
7. [Guidelines](#7-guidelines)
8. [Cameras](#8-cameras)
9. [Visuals, animation and performance](#9-visuals-animation-and-performance)
10. [Sound and vibration](#10-sound-and-vibration)
11. [Game modes and rules](#11-game-modes-and-rules)
12. [Teams and turn order](#12-teams-and-turn-order)
13. [AI opponents](#13-ai-opponents)
14. [Practice and teaching](#14-practice-and-teaching)
15. [Online play](#15-online-play)
16. [What is saved](#16-what-is-saved)
17. [Settings and accessibility](#17-settings-and-accessibility)
18. [Technical design](#18-technical-design)
19. [Build phases](#19-build-phases)
20. [Testing](#20-testing)
21. [Risks](#21-risks)
22. [Assumptions to confirm](#22-assumptions-to-confirm)

---

## 1. What we are building

A pool game where the balls behave like real balls, the table looks like a real table, and a friend can join by tapping a link. That is the whole product: no accounts, no levels, no achievements, no skins, nothing to unlock.

**Principles, in priority order.** When two conflict, the higher one wins.

1. **The shot must feel right.** If hitting a ball is not satisfying, nothing else matters.
2. **Physics never cheats.** The same shot on the same table gives the same result. No hidden dice, no help for the losing player.
3. **Playable on a mid-range phone.** Effects are dropped before frame rate is.
4. **Playing in under 30 seconds.** No account, no forced tutorial, no download screen beyond the first load.
5. **Rules are explained as they happen.** Every foul says what went wrong and what happens next.

---

## 2. Scope

### In scope

- Pool-specific 3D physics: power, spin, sliding, rolling, throw, cushions, jumps, curves and miscues
- Seven game modes: 8-ball, 9-ball, 10-ball, straight pool, snooker, cutthroat, killer
- Free sandbox practice, with a Fun Table for building bridges, slides, loops and more
- Lessons, drills and trick-shot challenges
- AI at five levels, with personalities
- Same-device play, and online parties by link or code
- 1v1, teams up to 4v4, and free-for-all
- Several table sizes and types, and several rooms
- Several camera angles, slow-motion replays and a replay studio that exports video
- A pool hall you can walk around, with visible opponents, your own hands, and full chalk effects
- A jukebox

### Out of scope

| Left out | Why |
|---|---|
| Achievements, levels, unlocks, rewards, daily challenges | Not wanted. The game is the reason to play |
| Accounts, profiles, player stats, rankings, leaderboards | Not wanted. A name and a link are enough to play with friends |
| Matchmaking with strangers | The game is for playing with people you know. It also avoids moderation |
| Skins of any kind: cues, cloths, balls, tables, outfits | Not wanted. One excellent default look for each item instead, and nothing to unlock or buy |
| Real-money play, betting, loot boxes | Legal and ethical burden, and it changes who the game is for |
| Free-text and voice chat | Needs moderation. Preset emotes cover the need, and friends already have a call app |
| VR, native app-store builds | The website can be added to the home screen. Revisit after launch |
| Blackball, three-cushion carom, one-pocket, bank pool, novelty table shapes | Good later additions. The rules engine must not block them |

---

## 3. Screens and flow

**The home screen is a view of the hall.** The menu is a rack of six barrels beside the table, with Play, Friends, Practice, Rooms, Music and Settings stencilled on the heads. Everything is one tap away. (Walking around the hall was dropped in favour of the approved design. See [DECISIONS.md](DECISIONS.md), number 6.) **Play now** and a party code box sit at the bottom. Low quality uses a still view of the room. The agreed look is in [design/](design/README.md).

```
Home
 ├─ Play now ......... resumes the last-used setup (default: 8-ball vs AI)
 ├─ Play ............. mode → opponent (AI / same device / online) → table and rules → match
 ├─ Friends .......... create or join by code → lobby → match → back to lobby
 ├─ Practice ......... sandbox / lessons / drills / challenges
 ├─ Music ............ music
 ├─ Rooms ............ move to another room
 └─ Settings
```

- A party link (`/p/ABC234`) opens the lobby directly. A guest only types a display name.
- During a match the screen shows: players and score, balls remaining, whose turn, shot clock, spin picker, power control, camera button, menu. Nothing else is permanent.
- Menus for a table appear lying on its cloth, in perspective. On narrow screens they become normal flat panels so text stays readable.
- Interface elements fade while balls are moving. Key hints can be hidden.
- **Leave and carry on later:** a match against AI is saved, and the home screen offers to resume it.
- **Speed up:** hold a button to fast-forward an opponent's turn or a slow roll.
- **Match end:** result, a replay of the winning shot, then **Rematch**, **Change setup** or **Leave**.

---

## 4. Physics

**The physics is our own.** The visual reference game is not a guide for how balls move, and nothing here should be tuned to match it. The only references are measured pool data and real table footage.

General-purpose game engines handle ball spin and sliding poorly, so the physics is written for this game. It lives in its own package with no graphics code, so the game, the guideline, the AI and the server all use exactly the same simulation.

### 4.1 Method

**Event-based simulation.** Between collisions, the motion of a sliding or rolling ball has an exact formula. The simulator solves for the time of the next event, jumps to it, resolves it, and repeats until everything stops.

Events: ball–ball contact, ball–cushion contact, ball–pocket entry, sliding becomes rolling, rolling becomes stopped, spinning stops, ball lands after a jump.

Why this over small fixed time steps:

- Fast balls can never pass through each other.
- A whole shot is computed in milliseconds, which the AI and guidelines depend on.
- A shot becomes a short list of motion segments, which is ideal for replays and for sending online.

### 4.2 Units and starting constants

SI units throughout: metres, kilograms, seconds, radians.

| Property | Allowed range | Start value |
|---|---|---|
| Ball diameter (pool) | 57.15 mm (2.25 in) [S] | 57.15 mm |
| Ball mass (pool) | about 170 g (6 oz) [S] | 170 g |
| Ball–ball restitution | 0.92–0.98 [S] | 0.95 |
| Ball–ball friction | 0.03–0.08 [S] | falls with surface speed, 0.08 slow to 0.03 fast [T] |
| Cloth sliding friction | 0.15–0.40 [S] | 0.20 [S] |
| Cloth rolling resistance | 0.005–0.015 [S] | 0.0115 on medium cloth |
| Side-spin slowdown | 5–15 rad/s² [S] | 10 rad/s² |
| Cushion restitution | 0.6–0.9 [S] | 0.9 of the energy-based kind, dropping at high speed [T]. A rolling ball keeps about half its speed in all |
| Ball–slate restitution | 0.5–0.7 [S] | 0.6 |
| Cue tip restitution (leather) | 0.71–0.75 [S] | 0.73 |
| Cue tip friction | 0.6 [S] | 0.6 |
| Cue mass | n/a | 0.54 kg (19 oz) [T] |

### 4.3 Ball motion

With `v` = velocity, `ω` = spin, `R` = radius, `ẑ` = up, and `u` = velocity of the point touching the cloth:

```
u = v + R (ẑ × ω)

Sliding (u ≠ 0):   dv/dt = −μs g û        dω/dt = (5 μs g / 2R)(ẑ × û)
                   lasts for t = 2|u| / (7 μs g)
Rolling (u = 0):   dv/dt = −μr g v̂        ω_xy = (ẑ × v) / R
Spinning:          |ω_z| falls at a constant rate, independent of the above
Airborne:          gravity only, spin unchanged
```

Top spin, draw, stun, swerve and massé all come out of these equations. None is a special case or scripted effect.

### 4.4 Cue strike

Inputs: aim direction, cue speed `V`, tip offset (side and vertical), cue elevation.

- **Ball speed:** `v = (1 + e) V / (1 + m/M + (5/2)(d/R)²)`, where `d` is the tip's offset from centre. Off-centre hits are slower and carry more spin.
- **Spin:** magnitude `5 v d / (2 R²)`, on the axis set by the offset direction.
- **Squirt:** side spin pushes the cue ball slightly off the aim line, away from the side struck. The amount is a property of the cue and does not depend on speed [S].
- **Elevation:** a raised cue drives the ball into the slate. It hops (jump shots), and side spin then curves it (swerve and massé). A slight minimum elevation applies when the cue must clear a rail or a ball.
- **Miscue:** tip friction of 0.6 means the tip slips beyond about `0.51 R` from centre. The picker marks this edge. Beyond it the shot becomes a weak, wrong-direction hit with its own sound.
- **Chalk:** a fresh tip has the full 0.6 friction. It wears a little with each shot, more with spin and power, down to about 0.35 when bare [T]. The safe area on the spin picker shrinks to match, from about `0.51 R` to `0.33 R`. Chalking restores it. An **Auto-chalk** setting does this for the player and is on by default for beginners.
- **Cue collision:** the cue cannot pass through rails or balls. If a shot is blocked, elevation rises automatically.

**Power range.** Maximum cue-ball speed is about 3 m/s in the lower half of the power control, 4.5 m/s (10 mph) for a normal full-power shot, and 11–13 m/s (25–30 mph) on a break. These follow published speed bands [S]. The control is curved so soft shots get the most precision.

### 4.5 Collisions

**Ball to ball**
- Normal impulse from restitution, plus friction limited by `μ × normal impulse` and by the amount needed to stop surface slip.
- This produces throw and spin transfer, which matter for realistic aiming.

**Ball to cushion**
- The cushion nose touches above the ball's centre, at 63.5% of ball diameter [S], so the impulse has a downward part.
- Friction at the nose makes running side lengthen the angle and check side shorten it.
- Harder hits come off shorter.

**Pockets**
- Modelled as real geometry: two angled jaws with rounded points, a shelf, and a drop edge. Balls can rattle, hang in the jaws, or bounce out.
- A pocket accepts slow balls more easily than fast ones because of this geometry, not a rule.

**Off the table**
- A ball that clears the rails is out of play and handled by the rules engine.

### 4.6 Where randomness is allowed

You asked for real randomness. In real pool it comes from the player and the equipment, not the balls, so that is where it goes:

| Source | What varies | When it is fixed |
|---|---|---|
| Rack | Gaps of 0–0.1 mm between balls [T], so no two breaks match | When balls are racked |
| Table condition | Small variation in cloth speed and cushion bounce | Start of match, same for everyone, shown to players |
| The player's stroke | In **Real stroke** mode, a crooked swipe sends the shot off line ([6.3](#63-stroke-modes)) | The player's own hand |
| AI stroke | Aim, speed and tip errors based on level | Each AI shot |

All of it comes from a stored seed, so any shot can be replayed exactly. There is never a random change to a ball after it is hit.

### 4.7 Same result on every device

- Physics code uses only `+ − × ÷` and `sqrt`, which JavaScript engines compute identically. Browser functions such as `Math.sin` can differ slightly between engines, so the package has its own versions.
- Balls are always processed in a fixed order, and ties are broken by ball number.
- Each finished shot yields a checksum of final positions, used online to detect mismatches.

### 4.8 Jump, curve and massé shots

These are core shots, available in every mode and from Phase 1. They come from the cue-strike model above, not from special buttons.

| Shot | How the player does it | What must happen |
|---|---|---|
| **Jump** | Raise the cue to roughly 40–60°, medium to hard | The ball is driven into the slate, bounces, and can clear a full ball. It lands, may hop again, then slides and rolls |
| **Small hop** | Slight elevation, hard hit | The ball leaves the cloth briefly. It can strike an object ball above centre |
| **Swerve** | Slight elevation with side spin | A gentle curve that grows as the ball slows |
| **Massé** | Raise to 60–85°, off-centre | A tight curve around a blocking ball, or back towards the player |
| **Draw, follow, stop, stun** | Low, high, or centre tip | As in the tests below |

- The jump cue makes jumps easier because it is shorter and lighter, but it cannot be used for normal power shots.
- Scooping under the ball is a foul in all official modes. The tip cannot be placed low enough to scoop, so an attempt is a miscue.
- The guideline shows a jump as a raised arc with its landing point.

### 4.9 Fun Table pieces

Bridges, slides, loops and seesaws involve curved and moving surfaces, which the event-based method does not suit. The Fun Table ([14.5](#145-fun-table)) uses a second solver with very small fixed steps, sharing the same ball constants, cue strike and repeatable maths. Balls therefore still feel like the same real balls: too slow and they roll back down a slide, too fast and they fly off a bridge.

It is never used for normal games. Limits per table: 30 pieces and 22 balls, so phones keep up.

### 4.10 Physics acceptance tests

| Test | Expected |
|---|---|
| Centre hit, no spin, long roll | Speed when rolling begins is 5/7 of starting speed (±0.5%) |
| Rolling distance | `v² / (2 μr g)` (±0.5%) |
| Straight stop shot | Cue ball stops within 5 mm of the contact point |
| Stun shot at an angle | Balls separate at close to 90° |
| Rolling cue ball, half-ball hit | Cue ball deflects by roughly 30–35° |
| Follow and draw | Cue ball goes forward and backward respectively, further with more offset |
| Running and check side off a cushion | Angle lengthens and shortens respectively |
| Jump at 45°, two-thirds power | Clears a full ball placed 30 cm away |
| Massé | Curves around a blocking ball in both directions |
| Bare tip | Miscues at an offset that is safe when freshly chalked |
| Energy | Never increases, in 10,000 random shots |
| Overlap | No two balls ever overlap by more than 0.001 mm |
| Repeatability | 10,000 random shots give identical checksums in Chrome, Safari, Firefox and Node |

---

## 5. Tables, balls and equipment

### 5.1 Tables

| Table | Playing surface | Balls | Used for | Phase |
|---|---|---|---|---|
| 7 ft bar table | 1.98 × 0.99 m | 57.15 mm | Casual, small screens | 1 |
| 8 ft home table | 2.24 × 1.12 m | 57.15 mm | Home play | 1 |
| 9 ft tournament table | 2.54 × 1.27 m | 57.15 mm | Default | 1 |
| 12 ft snooker table | 3.569 × 1.778 m [S] | 52.5 mm | Snooker | 2 |

**Pocket cut (pool tables):**

| Setting | Corner mouth | Side mouth |
|---|---|---|
| Forgiving | 127 mm | 137 mm |
| Standard | 114–117 mm [S] | 127–130 mm [S] |
| Tight | 108 mm | 121 mm |

Standard jaw angles are 142° for corners and 104° for sides [S].

**Cloth speed:** slow, medium, fast. Changes rolling resistance only.

### 5.2 One finished look

There are no skins. Each item has one carefully made design:

- **Table and cloth:** set by the room, so each room looks complete. Tournament blue is the default cloth. Snooker is green.
- **Balls:** one standard pool set and one snooker set.
- **Colour-blind-friendly balls:** an accessibility setting, not a skin.

Rooms change the look only, never the physics.

### 5.3 Cues

Two playing cues (standard and low-squirt), a break cue and a jump cue. All players can use all four from the start. The switch is automatic for the break and manual otherwise.

Each cue has one fixed design, so players can tell the four apart at a glance.

---

## 6. Shot controls

### 6.1 The shot, step by step

1. **Aim.** Drag on the table to rotate the cue.
2. **Fine-tune.** Use the fine-aim wheel at the screen edge. One full swipe is about 1°.
3. **Set spin (optional).** Tap the cue-ball icon and move the dot.
4. **Tilt the cue (optional).** Use the elevation slider, for jump and curve shots.
5. **Call (if the mode needs it).** Obvious shots are called automatically. Tap a ball and pocket to change it.
6. **Shoot.** Pull back and release, or pull back and push forward.

### 6.2 Inputs by device

| Action | Touch | Mouse and keyboard |
|---|---|---|
| Aim | Drag on table | Move or drag mouse |
| Fine aim | Edge wheel | A and D, or hold Shift while dragging |
| Power | Pull the power bar down, release | Hold click and pull back, or hold Space |
| Cancel a shot | Slide the power bar back to zero | Right-click or Esc |
| Spin | Tap cue-ball icon, drag dot | Same, or Alt + arrow keys (add Shift for small steps), or Alt + drag |
| Elevation | Slider | Same, or Alt + scroll wheel |
| Chalk the tip | Tap the chalk cube | K |
| Stand up, walk round the table | Swipe down, then drag | S, then A and D. W gets back down to aim |
| Clear spin and tilt | Double-tap the icon | C |
| Fast-forward | Hold on-screen button | Hold F |
| Watch the last shot again | Replay button | T |
| Move the cue ball (in hand) | Drag it, with a magnifier above the finger | Drag it |
| Change view | View button, or swipe across it | 1–6 |
| Move the camera | Two-finger drag, pinch | Right-drag, scroll wheel |

- Touch targets are at least 44 px. The finger must never cover the ball being aimed at.
- Phones are played sideways only. Held upright, the game asks for the phone to be turned.
- Left-handed layout mirrors all edge controls.

### 6.3 Stroke modes

- **Assisted (default):** power comes from the pull. Direction is exactly what was aimed.
- **Real stroke:** pull back and push forward. Forward speed sets power, and sideways drift in the swipe turns into aim error. Harder and very satisfying once learned.

The host chooses which modes are allowed in online matches.

### 6.4 Ball in hand

The cue ball lifts, follows the finger, and cannot be put where it overlaps a ball or lies outside the permitted area. Illegal areas are shaded.

---

## 7. Guidelines

The lines are drawn at the height of the balls' centres, so they meet the balls and pockets exactly in every view.

The guideline is **calculated by the real simulation** using the current power, spin and elevation. With draw set, the line shows the cue ball coming back.

Before the cue is pulled back there is no power yet, so the line is drawn for the power last used, or last pulled to and let down again. A white mark beside the power cue shows which.

| Level | Before contact | Object ball after contact | Cue ball after contact |
|---|---|---|---|
| **Extended** | Line + ghost ball | Full path, through up to 2 cushions or into the pocket | Full path, through up to 2 cushions |
| **Full** | Line + ghost ball | Up to 60 cm | Up to 40 cm |
| **Short** | Line + ghost ball | Up to 20 cm | Direction tick only |
| **Contact only** | Line + ghost ball | None | None |
| **Off** | None | None | None |

**Default by difficulty**

| AI level | Default guideline |
|---|---|
| Rookie | Extended |
| Casual | Full |
| Club | Short |
| Pro | Contact only |
| Master | Off |

- Against AI, players can change the guideline separately from the level.
- Online, the host sets one level for everyone.
- In practice, a slider sets the length freely, up to the entire shot.
- If the first ball hit would be a foul, the ghost ball turns to a cross. This is off at Contact only and below.
- Lines differ by pattern as well as colour: solid for the cue ball, dashed for the object ball.

---

## 8. Cameras

**You can aim and shoot from every one of these views.** No view is only for looking. Switching never changes the aim, spin, power or tilt already set.

| # | View | What you see | How aiming works there |
|---|---|---|---|
| 1 | **Eye** (default) | Down behind the cue, eyes just above it | Drag sideways to turn the cue. Best for the line of the shot |
| 2 | **Standing** | Behind the cue at standing height, looking down the table | Same as Eye, with more of the table in view |
| 3 | **Top** | The whole table from straight above | Point at where the cue ball should go, or drag around it. Best for planning and small phones |
| 4 | **Side** | Low beside the cue ball, looking across the shot | Drag to turn. Best for judging draw, follow and jump shots |
| 5 | **Corner** | Raised view from a corner, as on TV | Point at a ball or pocket to aim, then fine-tune |
| 6 | **Free** | Anywhere you move the camera around the table | One finger or left-drag aims. Two fingers or right-drag moves the camera |

**The same in every view**
- Spin, tilt, power, fine aim, chalk, ball in hand and calling a pocket all work, by touch and by mouse.
- The guideline and ghost ball are drawn correctly for that view, at the level chosen in [section 7](#7-guidelines).
- A shot that will jump over a ball is drawn in orange and says so. In white it looks like a line straight through the ball.
- The view can be changed at any time before the strike, even halfway through aiming. Phones start in Top and larger screens in Eye. Players can choose their own starting view in Settings.
- The same input gives exactly the same shot. The view never affects the physics.

**When someone else is playing**
- With people shown, Eye, Standing and Side step back to a seat across the table, so you watch them walk round, get down and play. From behind their cue you would be inside them. The seat is chosen for a clear view of the shot, stays behind where people walk, and your own body is not in the picture.
- Top, Corner and Free stay as they are. Choosing a view during their turn, or "Keep my camera", keeps that view.

**After the strike**
- The view stays where it is, or moves to one of two watching views: **Follow**, which tracks a ball, or **Pocket**, which looks out from the called pocket. "Keep my camera" stops all automatic movement.
- When the balls stop, the camera returns to the view the player last shot from.

- Cameras never enter walls, lamps or the table. If the cue, a hand or an opponent would block the shot, it fades.
- **Replays:** any shot can be replayed from any view at 1×, 0.5× or 0.25×. The game offers one automatically for winning shots, long pots and multi-cushion shots, and it can always be skipped.
- With reduced motion on, cameras cut instead of sweeping.

### 8.1 Replay studio

Opened from the pause menu or the match result. It covers the current or just-finished match. Players export anything they want to keep.

- **Every shot of the match** on a timeline, with cuts, start and end points, and a one-tap **Highlights only**
- **Cameras per shot:** Director (chooses angles automatically), player's eye, facing the player, follow the ball, along the rail, from the corner, overhead, free
- Zoom, tilt, 1×, ½×, ¼×, and automatic slow motion at each pot
- Optional ball trails and player names
- **Export video:** wide, tall or square, at 720p, 1080p or 4K, with music, table sound only, or silent. Options the device cannot handle are hidden
- **Photo mode** for still images
- **Share a shot:** a link that lets a friend watch it, then try it from the same position

---

## 9. Visuals, animation and performance

### 9.1 Visual reference

**Reference: [playpoolwith.me](https://playpoolwith.me/)**, a browser game titled *Nightcap: pool and snooker after dark*. Open it before starting any visual work. **It is the minimum bar.** Rackhouse should share its mood and look clearly more realistic.

**What to carry over**

| Element | What the reference does |
|---|---|
| Light | Warm shaded lamps make the table the brightest thing in a dark room. Neon and wall lights colour the background |
| Palette | Deep red-brown shadows, amber highlights, cream text, saturated cloth |
| Setting | A believable bar: brick, wood floor, patterned ceiling, bottles, booths, candles, plants, a sleeping cat |
| Second place | A rooftop at dusk with a skyline, string lights and a fire bowl, for a complete change of mood |
| Aim view | Low behind the cue, with the player's bridge hand on the cloth and the room softly behind |
| Opponents | People with their own look and manner stand by the table, hold a cue, get down on shots and talk a little |
| Menus | The room is the menu, and panels lie on the cloth |
| Type | A rounded, heavy display face for titles, with a plain, readable face for everything else |

**Where Rackhouse must be better**

| Area | Seen in the reference | Our target |
|---|---|---|
| People | Cartoon style: large heads, simple skin and hair | Natural proportions, real fabric, detailed hands, subtle faces |
| Cloth | Smooth, even colour | Visible weave up close, nap direction, chalk and wear, slight tracks |
| Chalk | A few soft white puffs at the strike | Fine coloured dust that catches the lamp ([9.4](#94-chalk)) |
| Balls | Clean highlights | Reflections of the lamps and neighbouring balls, faint scuffs and fingerprints |
| Wood and pockets | Good grain, plain black pockets | Worn edges, varnish reflections, stitched leather, visible depth |
| Small windows | Bottom menu labels overlap at about 800 px wide | Nothing overlaps from 320 px upward |
| Physics | Not to be copied | [Section 4](#4-physics) |

*These notes come from still images of the site in one browser window. Motion, sound and its highest picture setting still need a look by whoever does the art.*

**Reference, not source.** Match the mood and the quality, never the assets. The name, logo, characters, room layouts, music, wording and code must all be our own.

**Pass mark:** show 10 people matching views from both games, unlabelled. At least 8 should call Rackhouse the more realistic one. Run this at the end of Phases 1, 2 and 4.

### 9.2 Look

A real pool hall at night: a pool of warm light over the table and a darker room behind it. This is attractive, and it puts detail where the player looks while keeping the background cheap.

- **Balls:** polished resin with a clear reflection of the lamp and room, printed numbers, and true rotation from the physics.
- **Cloth:** fine woven texture, soft sheen, faint chalk marks and wear near the spots.
- **Table:** wood grain, inlaid sights, leather or metal pockets, visible cushion shape.
- **Shadows:** soft contact shadows under every ball, matched to the lamps.
- **Room:** a real 3D model whose light is worked out ahead of time by a path tracer, so it stays sharp from every camera and costs little to draw.

### 9.3 Rooms

| Room | Mood | Phase |
|---|---|---|
| The Rackhouse | Timber racks of barrels, copper, stone and warm lamps. The signature room | 1 |
| Corner Bar | Neon, jukebox, worn table | 2 |
| Basement | Home table, string lights, sofa | 2 |
| Arena | Dark seating, spotlights, quiet crowd | 2 |
| Rooftop | Open air above the city, changing from dusk to night | 2 |
| Snooker Club | Wood panels, green shades | 2 |

Each room has small signs of life, such as a flickering sign, candlelight, drifting dust or a resident animal. All of it is removed at Low quality.

### 9.4 Chalk

Chalk is what makes a close-up feel real, so it gets its own list. All of it is in Phase 1.

1. **Chalking the tip.** The player stands up straight with the cue upright, and the other hand works the cube on the tip ([9.6](#96-animation)). Dust falls and there is a dry squeak. It takes about 3 s with a person shown and 2 s without. It can be cut short by aiming or shooting, and can be done while waiting.
2. **The tip.** Fresh chalk is bright and even. It wears patchy as shots are played, matching the grip in [4.4](#44-cue-strike).
3. **The strike.** A small burst of chalk-coloured dust leaves the tip, drifts through the lamp light and settles. It is stronger with power and with fresh chalk.
4. **The cue ball.** A faint smudge stays where the tip struck and rolls with the ball. It fades over several shots.
5. **The cloth.** Light marks build up where shots are played, especially at the break spot. They stay for the match and brush off between matches.
6. **The cube.** It sits on the rail, wears hollow with use, and matches the cloth's colour.
7. **Miscue.** A larger, lopsided puff, a sharp click, and a bright scuff on the ball.
8. **The break.** The largest burst, plus dust lifting from the cloth under the rack.

Marks never affect how balls roll. Low quality keeps items 1, 2 and 6 and a simple version of 3.

### 9.5 People and hands

- **Your hands:** a realistic bridge hand on the cloth, changing to a rail bridge or raised bridge when the shot needs it, plus the grip hand when standing. Hands are placed from where the cue is, so they always hold it. Skin tone and body can be set in Settings.
- **Opponents:** full figures who walk around the table, study angles, chalk up, get down, make practice strokes and react. They stand back when it is your turn and never block your view.
- **Style:** realistic proportions and materials, slightly simplified faces. Aiming for perfect human faces tends to look unsettling and costs too much on phones, so effort goes into clothing, posture, hands and movement.
- **Speech:** short captions with a personality, at most one every few shots. Can be turned off.
- **Online players** are each given a different figure automatically.
- **Not on phones by default:** figures are off and never downloaded unless the player turns them on. See [9.7](#97-quality-levels).

### 9.6 Animation

**The controls are real objects too.** Power is a rendered cue drawn back from a ball, spin is set on a rendered cue ball, and chalk is a rendered cube. Key hints run along the bottom where there is a keyboard.

- **Shooting:** one continuous movement, the same shot seen from any view ([section 8](#8-cameras)):
  1. **Settle:** the bridge hand lands on the cloth and the cue comes level.
  2. **Practice strokes:** small movements that follow the player's own power control.
  3. **Pull-back:** distance matches the power chosen.
  4. **Strike:** speed matches the shot. The tip meets the ball at the exact spot picked for spin, on the exact frame the physics starts.
  5. **Follow-through:** long and smooth for follow, short for stop, a quick snap back for draw.
  6. **Stand up:** the hand lifts and the cue clears the table before any ball can reach it.
- **Shots with their own movement:** break (longer, harder, body rising), jump (steep cue, short jab), massé (near-upright cue, raised bridge), rail shots (hand on the wood), stretched shots (mechanical bridge), and miscue (tip skids off).
- **Every movement below has to look right from every camera: Eye, Standing, Top, Side, Corner and Free.** Check each one before calling a movement done. No body part, cue or stick may pass through the table, a ball or the player, in any view, still or moving. Nobody is ever drawn with parts missing, except your own body in Eye and Standing, where you see your own arms.

| Movement | What it has to look like |
|---|---|
| **Walking** | Feet stay where they land, weight shifts from side to side, and the free arm swings. The cue is carried upright. They go round the table, never through it |
| **Getting down** | Step in, plant the feet, bend from the hips, then the bridge hand reaches over the rail and comes down onto the cloth. The cue swings level last. Standing up is the reverse |
| **The stroke** | The upper arm stays still and the forearm swings like a pendulum. Practice strokes, a short pause at the back, then a smooth speeding up through the ball. The head stays still. The body comes up only after the follow-through |
| **Normal reach** | Open bridge on the cloth, about 15 to 25 cm behind the ball |
| **Ball near the cushion** | Hand flat on the rail, cue between the fingers, slightly raised |
| **Ball against the cushion** | Fingertips on the rail edge, cue raised just enough to clear it |
| **Ball close to the player** | Short bridge, grip moved forward, more upright |
| **Long stretch** | Leaning over the table, one foot off the floor or a leg back, grip near the end of the cue |
| **Out of reach** | The bridge stick, laid flat and held down by the free hand, elbow out |
| **Over another ball** | Fingertips only, hand high, cue steep |
| **Break** | A longer bridge and a wider stance. The weight goes back on the pull, then the hips drive forward, the chest and head rise, the elbow comes round the side and the back heel leaves the floor. The cue runs well through where the ball was |
| **Jump** | Front hand on its fingertips, back hand high with the elbow bent. The head stays still. A short jab stopped by the cloth, then the cue lifts out of the way and the body straightens |
| **Massé** | Close to the ball, facing it, as upright as both hands allow, head beside the cue. The hand is lower on the cue than usual, because a full cue on end is taller than the player. A short drop, stopped by the cloth, then up |
| **Far across the table, raised** | One thigh goes up on the rail with the shin hanging outside it, the other foot stays on the floor, and the shoulder of the back hand turns and slides towards the ball. The leg goes up before the hips move in, and comes down after they move out |
| **Miscue** | The tip skids off the ball to the side it was on, turning about the front hand, and shivers. The player flinches, head up and back |
| **Raised and out of reach** | Up to about 45° the bridge stick, with a taller head so the cue rests on it. Steeper than that, the front hand is planted on the table to lean on and the cue is played with the other hand alone |
| **Chalking** | They stand up straight, cue upright in front of them with its butt near the floor or held at the waist, the tip at chest to chin height. The other hand brings the cube down onto the tip and twists it across a few times while the cue turns slowly. A look at the tip, a puff of dust, the cube goes away, and they get back down on the same line |

- **In Top view** the cue, shadow and pull-back stay clearly visible from above. **In Side view** the tip height on the ball can be seen.
- **Cue:** slight shaft flex on hard hits, lifting to elevate
- **Chalk:** everything in [9.4](#94-chalk)
- **Hands and people:** everything in [9.5](#95-people-and-hands)
- **Balls:** roll, slide, jump, land, curve, spin in place, rattle in the jaws, drop, and roll along the return
- **Pockets and cushions:** leather gives as a ball lands, cushions flex slightly on hard hits
- **Rack:** balls gather, the triangle settles and lifts away
- **Opponents:** you see them aim, hesitate, re-aim and stroke. This applies to both AI and online players
- **Interface:** quick and quiet. Nothing blocks the next shot

### 9.7 Quality levels

**The game picks a starting point from the device. The player can always change it.**

| Device | Starting quality | Opponent figures |
|---|---|---|
| Phone | Low. A strong phone that passes the speed test gets Medium | **Off, not downloaded** |
| Tablet | Medium, or Low if the speed test is poor | Off, not downloaded |
| Laptop or desktop, built-in graphics | Medium | Simple |
| Laptop or desktop, strong graphics | High | Full |

**How the device is identified**
1. Touch input and screen size separate phones, tablets and computers.
2. The browser's reported processor cores, memory and graphics chip refine the guess. Some browsers hide these, so a missing value counts as unknown, not weak.
3. A speed test of about a second runs on the real table behind the loading screen and settles it.

These checks happen on the device and nothing is sent to the server.

**What each level does**

| | Low | Medium | High |
|---|---|---|---|
| Resolution scale | up to 1.25× | up to 1.5× | up to 2× |
| Ball reflections | Static room image | Static room image + lamp highlights | Adds nearby balls |
| Shadows | Blob | Soft contact | Soft, real-time |
| Room | Flat backdrop image | Simple 3D | Full 3D with ambient motion |
| Chalk | Reduced ([9.4](#94-chalk)) | Full, fewer particles | Full |
| Your hands | Simple | Detailed | Detailed |
| Post effects | None | Light colour grading | Adds blur and glow |

**Opponent figures are their own setting: Off, Simple or Full.** It is separate from quality, so someone on a phone can turn people on, and someone on a computer can turn them off.
- **Off:** no character files are downloaded. The opponent's cue still aims, hesitates and strokes, with their name and picture beside it, so turns remain easy to follow.
- Turning figures on downloads them then, and shows the size first.

**The player's choice wins.** Once someone picks a setting, the game remembers it on that device and never changes it by itself. If play becomes slow, it suggests a lower setting in one line and leaves the decision to them. Before any choice is made, it may lower quality by itself, between shots only.

Quality never affects physics, rules, guidelines or anything else that could give an advantage.

### 9.8 Performance budgets

| Measure | Budget |
|---|---|
| Frame rate | 60 fps on a mid-range phone at its starting quality. Never below 30 on an older phone at Low |
| First load to playable | under 5 s on 4G, at most 5 MB transferred |
| Each extra room | at most 4 MB, loaded on demand |
| Each opponent | at most 1.5 MB, loaded after the table is playable, and only if figures are on |
| Draw calls | at most 120 on Medium |
| Triangles on screen | at most 250,000 on Medium with simple figures, 100,000 on Low |
| Simulating one shot | under 10 ms typical, under 50 ms for a break, on a mid-range phone |
| Guideline update | under 4 ms |
| Battery | Rendering drops to 30 fps or less when nothing moves, and stops in a hidden tab |

---

## 10. Sound and vibration

Sound is half of what makes a shot feel real, so basic sound is in Phase 1.

- **Ball hits:** several recorded samples per strength, mixed by actual impact speed, with slight pitch variation
- **Others:** cue strike (changes with tip offset), miscue, cushion thud, pocket drop, ball return, rolling on cloth, chalk, rack
- **Position:** sound comes from where it happens on the table
- **Room:** quiet ambience per room, such as low chatter, glasses, rain or city noise
- **Jukebox:** a machine in the room with a small set of original or licensed tracks, its own volume, and sound that comes from where it stands
- **Vibration:** short pulse on strike and stronger on the break, where the device supports it

Phones only allow sound after the first tap, so audio starts on the first button press.

---

## 11. Game modes and rules

### 11.1 Referee

One rules engine serves all modes. After each shot, the physics hands it an event list: first ball hit, cushions hit after contact, balls pocketed and where, and balls off the table. Each mode is a separate module that turns that list into a **ruling**:

- legal or foul, with a plain-language reason
- balls to put back
- score changes
- who shoots next, and with what cue-ball placement
- any choice someone must make, such as accepting the table or re-breaking
- whether the rack or match is over

**Shown to the player:** a banner such as *"Foul: you hit the 9 first. Sam has ball in hand."* Tapping it replays the moment and shows the full rule.

**General fouls in all pool modes [S]**
- Cue ball pocketed or off the table
- Wrong ball hit first (where the mode has a required ball)
- No ball pocketed and no ball driven to a cushion after contact
- Object ball driven off the table
- Double hit, checked when the cue ball is very close to another ball
- Shot-clock expiry

If two things are hit at effectively the same time, the call favours the shooter [S]. Physical fouls such as touching balls or keeping a foot on the floor cannot happen here.

**Rule sets.** Each mode offers **Official** and **House**. House exposes individual switches, and the lobby shows every change from Official. Pool rules follow the World Pool-Billiard Association (WPA) rulebook effective 15 September 2025 [S].

### 11.2 8-ball

| Topic | Official rule [S] |
|---|---|
| Rack | 15 balls, front ball on the foot spot, 8 directly behind the front ball in the middle, one solid and one stripe in the back corners, rest random |
| Break | From behind the head string. A ball must be pocketed or at least 4 balls driven to a cushion |
| Illegal break | Opponent accepts the table, re-breaks, or makes the breaker break again |
| 8 pocketed on break | Legal: breaker chooses to spot the 8 and continue, or re-break. With a foul: opponent chooses to spot it and take ball in hand behind the head string, or re-break |
| Foul on break | Opponent accepts the table, or takes ball in hand behind the head string |
| Groups | Table stays open after the break. The first legally pocketed **called** ball decides groups |
| Calling | Ball and pocket on every shot except the break. "Safety" may be called, which ends the turn |
| Foul | Ball in hand anywhere |
| Win | Clear your group, then pocket the 8 in the called pocket |
| Loss | 8 pocketed early, on a foul, in the wrong pocket, or driven off the table |
| Three fouls in a row | No penalty in this mode |

**House switches:** call only the 8, ball in hand only behind the head string, groups decided on the break, 8 on break wins, 8 must go in the last pocket used.

### 11.3 9-ball

| Topic | Official rule [S] |
|---|---|
| Rack | Diamond, 1 at the front, **9 on the foot spot** in the middle |
| Break | Pocket a ball, or drive at least 4 balls to a cushion |
| Three-ball break rule | At least 3 balls in total must be pocketed or cross the head string. If not, the opponent may take the table (no push out) or hand it back. A 9 pocketed on such a break is spotted. Official for WPA ranking events, so it is on in Official and can be switched off in House |
| Play | Hit the lowest ball first. Any ball pocketed legally counts. No calling |
| Push out | Allowed on the shot after a legal break. The opponent then chooses who shoots |
| Win | Legally pocket the 9 at any time |
| Spotting | Only the 9 is ever put back |
| Three fouls in a row | Loses the rack. A warning is shown after the second |

### 11.4 10-ball

| Topic | Official rule [S] |
|---|---|
| Rack | Triangle, 1 at the front on the foot spot, 10 in the middle |
| Break | Same 4-ball requirement as 9-ball |
| Play | Lowest ball first, every shot after the break called. No safety call |
| Uncalled ball pocketed | Opponent chooses who shoots next |
| Win | Pocket the 10, called, **when it is the last ball**. Pocketed earlier, it is put back |
| Push out, three fouls | As in 9-ball |

### 11.5 Straight pool (14.1)

| Topic | Official rule [S] |
|---|---|
| Goal | First to a set score: 25, 50, 100 or 150 |
| Score | 1 point per ball on a legal called shot, including extra balls pocketed on it |
| Opening break | Pocket a called ball, or drive the cue ball and 2 object balls to a cushion. Otherwise −2, and the opponent may demand another break |
| Re-rack | After 14 balls, those 14 are racked with the front space empty, and the shooter continues |
| Interference | If the cue ball or 15th ball blocks the rack, follow the official placement table |
| Foul | −1, play from position, or from behind the head string if the cue ball was pocketed |
| Three fouls in a row | A further −15, all balls re-racked, offender breaks |

### 11.6 Snooker

- 15 reds (1 point), then yellow 2, green 3, brown 4, blue 5, pink 6, black 7.
- Alternate red and colour. Colours return to their spots until the reds are gone, then all six go in order.
- Fouls give the opponent at least 4 points, or the value of the ball involved if higher.
- Free ball when a foul leaves the next player snookered. The opponent may instead make the offender play again.
- Cue ball in hand is placed in the D.
- A tie is settled by a re-spotted black.
- **Miss rule:** simplified. In Official, the opponent may have the balls replaced when the shooter fails to hit a ball that was in clear view. It is off in House.
- Shorter versions with 6 or 10 reds.

*These points are from general knowledge. Check them against the current WPBSA rulebook (September 2024 edition or later) before coding.*

### 11.7 Cutthroat (3 or 5 players)

House game, no official rules.

- With 3 players, groups are 1–5, 6–10 and 11–15. With 5 players, each has 3 balls.
- Pocket other players' balls. The last player with a ball on the table wins.
- A turn continues while the player legally pockets an opponent's ball.
- On a foul, each opponent gets one ball back, if they have one off the table. This can revive an eliminated player (switchable).

### 11.8 Killer (3–8 players)

House game, made for parties.

- Everyone starts with 3 lives and takes **one shot** per turn.
- Pocket any ball legally to stay safe. Miss or foul and lose a life.
- The break shot costs no life. Balls are re-racked when the table is clear.
- Last player with lives wins.
- **Switches:** 1–5 lives, bonus life for pocketing two balls, 15-second clock.

### 11.9 Match settings

| Setting | Options |
|---|---|
| Length | Race to 1, 2, 3, 5, 7 or 9 racks |
| Who breaks first | Lag, coin toss, host's choice |
| Later breaks | Alternate (official), winner, loser |
| Shot clock | Off, 60, 35, 20 s. Official: 35 s, warning at 10 s, one 25 s extension per rack [S] |
| Concede | Rack or match, with confirmation |
| Stalemate | Offered when no progress is made for several turns. Both agree, then the original breaker breaks again |

---

## 12. Teams and turn order

- **Sizes:** 1v1, 2v2, 3v3, 4v4 and uneven teams such as 1v2. Free-for-all in cutthroat and killer.
- AI players can fill any seat on any team.

| Turn style | How it works | Default for |
|---|---|---|
| **Every shot** | Teammates alternate after each shot, even within one visit to the table. This is official doubles play [S] | Official rules |
| **Every turn** | One player shoots until they miss, then the other team plays. The next teammate takes the team's next turn | House and party |

- The order is set in the lobby and shown on screen as **now**, **next** and **after**.
- Breakers rotate within each team [S].
- For a push out handed back under **Every shot**, the partner shoots next [S].
- Teammates can point at a ball or pocket and draw a suggested line. Opponents don't see it. The host can turn this off.
- A player who leaves is replaced by AI or skipped, as the host chooses.

---

## 13. AI opponents

### 13.1 Goal

Opponents should feel like people of different ability. A weak player still makes easy shots. A strong player still misses sometimes. Nobody plays at a constant level.

**Fair play rule:** the AI uses the same physics and controls as the player. It never sees hidden information and never quietly plays better or worse because of the score.

### 13.2 How it picks a shot

1. **List candidates:** direct pots, combinations, banks, kicks, caroms and safeties.
2. **Remove** those that are blocked, too thin or foul.
3. **Simulate** each with several speeds and spins, including its own typical error.
4. **Score** by chance of success, next position, risk if missed, and what it leaves the opponent.
5. **Choose** according to level and personality. Lower levels sometimes take the second- or third-best shot, or one that merely looks good.
6. **Play** it with stroke error added.

This runs in a background thread so the display never stutters.

### 13.3 Levels

Tuned by automated matches ([13.6](#136-acceptance-targets)).

| | Rookie | Casual | Club | Pro | Master |
|---|---|---|---|---|---|
| Aim error (standard deviation) | 0.31° | 0.196° | 0.137° | 0.084° | 0.041° |
| Speed error | 15% | 10% | 6.5% | 4% | 2.5% |
| Spin use | Almost none | Follow, draw | Some side | Full | Full |
| Plans ahead | This shot | 1 ball | 2 balls | 3 balls | Whole rack |
| Plays safe | Never | Rarely | When stuck | Often | Whenever right |
| Banks and kicks | By luck | Easy ones | Common ones | Most | Most |
| Chance to misread a shot | 14% | 12% | 6% | 3% | 1% |

**Why this feels human.** Aim error is the same small angle on every shot, but its effect grows with distance, as it does for real players. Estimated chance of making a straight pot into a standard corner pocket:

| Shot | Rookie | Casual | Club | Pro | Master |
|---|---|---|---|---|---|
| Close: 30 cm + 30 cm | ~99% | ~99% | ~99% | ~99% | ~99% |
| Longer: 1 m + 1 m | ~20% | ~35% | ~60% | ~90% | ~99% |

These figures leave out misreads, pressure and the need to play position, all of which lower them.

### 13.4 Human behaviour

- **Form:** each match starts with a slightly good or bad day, and form drifts. A few makes build confidence, and a bad miss can shake it.
- **Pressure:** errors grow slightly on the winning ball. How much depends on personality.
- **Systematic habits:** a player may consistently undercut thin shots to the left, which an attentive opponent can exploit.
- **Honest mistakes:** hitting too hard and losing position, attempting a bad bank, forgetting the scratch.
- **Timing:** 2–4 s for easy shots and up to 12 s for hard ones, with practice strokes, camera walks and occasional changes of mind. Players can speed this up.
- **Manners:** a brief emote after a great shot. Never spam.

### 13.5 Personalities

| Name | Style |
|---|---|
| Nora | Patient, loves safeties, rarely flustered |
| Tico | Small and cheerful, with an enormous break and poor position |
| Priya | Textbook position, struggles when plans fail |
| Ace | Takes flashy shots, streaky |
| Silas | Slow, clever, excellent at banks |
| Jun | Fast and fearless, weak under pressure |

Any personality can play at any level. Each has their own look, way of moving and way of talking ([9.5](#95-people-and-hands)). None may resemble the characters in the visual reference.

### 13.6 Acceptance targets

Measured over at least 1,000 automated 8-ball racks per pairing:

- The lower of two neighbouring levels wins 25–40% of racks.
- Rookie beats Master in 1–5% of racks.
- Rookie makes at least 90% of close, straight pots.
- Master fails to clear the table from ball in hand at least 25% of the time.
- In a blind test, at least half of testers cannot reliably tell a Club AI from a human over one rack.

---

## 14. Practice and teaching

### 14.1 Sandbox

Everything about the table is under the player's control:

- Add, remove and drag any ball. Load any mode's rack.
- Quick starts: **one ball** (same shot until it drops), **a few balls** (five, spread out), **full rack**.
- Undo and redo without limit. **Retry** puts the table back and keeps the last aim, spin and power for small changes.
- Change table, pockets, cloth speed and guideline instantly.
- Show overlays: speed, spin, contact point, angles, full predicted path, trails of the last shot.
- Compare two attempts side by side as ghost trails.
- Save layouts, and share one as a link.
- Optionally turn the rules on, or play both sides.
- Open the **piece shelf** at any time to turn the table into a Fun Table ([14.5](#145-fun-table)).

### 14.2 Lessons

Each lesson is a short demonstration, a guided try, then a test without help. Each takes a few minutes.

| Course | Lessons |
|---|---|
| **1. Basics** | Controls, aiming with the ghost ball, power, legal shots and fouls |
| **2. Cue-ball control** | Stop, follow, draw, stun, the 90° and 30° rules |
| **3. Position** | Planning one ball ahead, choosing a side, using cushions |
| **4. Side spin** | Running and check side, squirt and swerve, throw |
| **5. Banks and kicks** | One-cushion banks, one-cushion kicks, diamond system |
| **6. Strategy** | Safeties, breaking clusters, the break, pattern play |
| **7. Special shots** | Jump, massé, combinations, caroms |

### 14.3 Coach

Available in practice and against AI. Not in games between people.

- **After a miss:** a plain explanation from the simulation, such as *"You hit it 2 mm too thick. Aim a little further left."* It separates aim, speed and spin errors.
- **Before a shot, on request:** a suggested shot with the reason, using the AI's planner.
- **After a match:** three moments that mattered, each opening in the sandbox to try again.

### 14.4 Drills and challenges

- **Drills:** repeatable tests for potting, position, breaks and safeties. Each shows how many you made out of ten, and nothing more
- **Trick shots:** set layouts with a goal, such as pocketing three balls in one shot
- No stars, medals or daily goals

### 14.5 Fun Table

Part of the sandbox, and purely for fun. Drop pieces onto the table, build something silly, and see if a ball makes it through.

| Group | Pieces |
|---|---|
| **Bridges** | Flat bridge, arched bridge, narrow plank, drawbridge that opens and closes |
| **Slides** | Straight slide, curved slide, spiral slide, drop chute |
| **Ramps and tracks** | Small ramp, jump ramp, straight track, bend, loop |
| **Bouncers** | Extra cushion, round bumper, spring pad, flipper |
| **Moving pieces** | Seesaw, spinner, windmill, swinging gate |
| **Targets and helpers** | Funnel, tunnel, hoop, dominoes, bell, extra pocket |

**Building**
- Drag a piece from the shelf, then turn it, raise it or stretch it with handles. Pieces snap together so slides meet bridges cleanly, and snapping can be turned off
- Add or remove balls, copy, undo, clear, and test at once
- A piece cannot be left overlapping a ball or another piece
- Works by touch on phones as well as by mouse

**Playing**
- Shoot with the normal cue, spin and jump controls
- **Free play:** no goal and no rules
- **Set a goal (optional):** pocket a chosen ball, go through every hoop, or ring the bell
- Slow motion and a follow camera that rides along with the ball
- Take turns with friends on the same device

**Ready-made tables:** at least ten, such as a long bridge over a gap, a spiral slide into a corner pocket, a windmill to time, a double loop and a domino run. Any of them can be opened and changed.

**Sharing:** send a table as a link. If it has a goal, its maker must complete it first, so every shared challenge is possible.

---

## 15. Online play

### 15.1 Parties

- Create a party, then share the link, code or QR code. Codes have 6 characters and omit look-alikes such as O and 0.
- 2–8 players and up to 20 spectators. No account needed.
- The lobby shows seats, teams, turn order, mode, rules, table, room, guideline, clock and stroke mode.
- The host changes settings, moves or removes players, and adds AI. If the host leaves, the next player becomes host.
- The party stays together between matches. The lobby shows a simple running score for the evening, such as Sam 3 – Alex 2, which disappears when the party closes.

### 15.2 Who can join

Only people with the link or code. There is no public list of rooms and no matching with strangers. The host can lock the party once everyone is in.

### 15.3 During the match

- Everyone sees the shooter's cue move live.
- 12 preset emotes, with rate limiting and mute.
- Spectators can use any camera but cannot see teammates' suggestions.

### 15.4 How a shot travels

1. The shooter sends only the inputs: direction, speed, tip offset, elevation, cue, called ball and pocket.
2. Their screen plays the shot immediately.
3. The server checks that it is their turn and the values are possible, then runs the same simulation and rules.
4. The server sends the result to everyone. Other players see the shot from the start.
5. If checksums differ, the server's version wins and the shooter's table is corrected.

Aim is sent about 10 times a second and smoothed. A shot is under 1 KB, so weak mobile connections are fine. Delay cannot affect the outcome because only one player acts at a time.

### 15.5 Dropped connections

- The match pauses for up to 60 s with a visible countdown, then AI takes the seat, at a level the host chose in the lobby.
- The player can return at any time and take the seat back.
- Refreshing the page or switching apps on a phone returns to the same match.

### 15.6 Fairness and safety

- The server decides every result, so clients cannot invent one.
- Aim-assist programs cannot be fully prevented in any pool game. Among friends, with nothing at stake, this is acceptable.
- The host can remove a player, and anyone can mute another player's emotes.
- Party codes cannot be guessed in practice: attempts are rate-limited and codes expire when the party closes.

---

## 16. What is saved

There is no progression system. Every room, table, mode, cue, lesson and AI level is open from the start.

The game remembers only what is useful, on the player's own device:

- settings and the last-used match setup
- display name
- an unfinished match against AI, to carry on later
- sandbox layouts and Fun Tables the player made
- which lessons have been opened, so the list can mark the next one

**Sharing needs no storage.** A layout, Fun Table or shot is small enough to fit inside its link.

---

## 17. Settings and accessibility

- **Graphics:** quality (Auto, Low, Medium, High), opponent figures (Off, Simple, Full), frame limit, battery saver. Changes apply at once, without a reload
- **Sound:** master, effects, ambience, music, vibration
- **Controls:** sensitivity, handedness, stroke mode, auto-chalk, remappable keys
- **Table:** room, bridge-hand skin tone
- **Help:** controls, rules for each mode, send feedback, report a problem with the last shot attached
- **Display:** units, text size, language (English first, with text ready for translation)
- **Accessibility**
  - Colour-blind-friendly balls. Stripes, solids and numbers always differ by more than colour
  - Outline for legal target balls
  - Reduced motion, high-contrast interface
  - Full keyboard play, screen-reader labels in menus, spoken rulings
  - Captions for important sounds
  - Shot clock can always be turned off

---

## 18. Technical design

### 18.1 Choices

| Part | Choice | Reason |
|---|---|---|
| Language | TypeScript everywhere | Same physics and rules in browser and server |
| 3D | Three.js on WebGL 2 | Mature and runs on nearly all current phones |
| Menus | React, outside the 3D view | Fast to build. The game loop never depends on it |
| Build | Vite, pnpm workspaces | Simple and quick |
| Physics | Own package ([section 4](#4-physics)) | Accuracy and repeatability |
| Background work | Web Workers | AI and long predictions never block drawing |
| Server | Cloudflare: one Worker for the website, one Durable Object per party. The same room code also runs in a small Node.js server, for your own computer and for tunnels | Free to run, shares code with the game |
| Data | None. Player data stays in the browser, and live rooms in server memory with a short-lived copy on disk | Nothing to register for, cheap to run, little to go wrong |
| Offline | Service worker, installable web app | Practice and AI work without a connection |
| Tests | Vitest, Playwright | Unit and full-browser tests |

### 18.2 Project layout

```
rackhouse/
├─ apps/
│  ├─ web/            game client: scene, cameras, controls, menus
│  ├─ server/         party rooms, and a Node server for running at home
│  └─ worker/         the same party rooms on Cloudflare
├─ packages/
│  ├─ physics/        simulation, no dependencies
│  ├─ rules/          referee and one module per mode
│  ├─ ai/             shot planning, levels, personalities
│  ├─ shared/         types, message formats, table definitions
│  └─ content/        lessons, drills, challenges as data files
├─ assets/            models, textures, sounds, licences
└─ tools/             AI tournaments, physics comparison, asset compression
```

**Boundary rule:** `physics`, `rules` and `ai` never import anything from `apps` or any graphics library.

### 18.3 Core types

```ts
type BallId = number;                    // 0 = cue ball
type Vec3 = { x: number; y: number; z: number };

interface BallState {
  id: BallId;
  pos: Vec3;
  vel: Vec3;
  spin: Vec3;
  motion: 'still' | 'spinning' | 'rolling' | 'sliding' | 'airborne' | 'pocketed' | 'off';
}

interface ShotInput {
  aim: { x: number; y: number };         // unit direction
  cueSpeed: number;                      // m/s
  tip: { side: number; vertical: number }; // fraction of ball radius
  elevation: number;                     // radians
  // tip chalk is tracked in match state, not sent, so a client cannot fake it
  cue: 'standard' | 'lowSquirt' | 'break' | 'jump';
  cueBallPlacement?: { x: number; y: number };
  call?: { ball: BallId; pocket: number } | 'safety' | 'pushOut';
}

interface ShotResult {
  segments: MotionSegment[];             // enough to replay the shot exactly
  events: ShotEvent[];                   // contacts, cushions, pockets, off table
  final: BallState[];
  checksum: string;
}

interface Ruling {
  legal: boolean;
  fouls: { code: string; message: string }[];
  spotted: BallId[];
  scoreChanges: Record<string, number>;
  next: { playerId: string; cueBall: 'inPlace' | 'inHand' | 'behindHeadString' | 'inD' };
  choice?: { playerId: string; options: string[] };
  rackWinner?: string;
  matchWinner?: string;
}

interface GameMode<State> {
  id: string;
  setup(options: MatchOptions, seed: number): State;
  legalTargets(state: State): BallId[];
  judge(state: State, shot: ShotInput, result: ShotResult): { state: State; ruling: Ruling };
  applyChoice(state: State, option: string): { state: State; ruling: Ruling };
}
```

### 18.4 Online messages

| From player | From server |
|---|---|
| `join`, `leave`, `ready` | `roomState` (full, on join and reconnect) |
| `setOptions`, `setSeat` (host) | `roomChanged` |
| `aim` (about 10 per second) | `aim` (to others) |
| `placeCueBall`, `shoot` | `shotResult`, `ruling` |
| `choose`, `concede`, `emote` | `clock`, `emote`, `playerStatus`, `error` |

Every message carries a protocol version. An outdated client is asked to refresh.

### 18.5 Stored data

- **Browser:** the items in [section 16](#16-what-is-saved).
- **Server:** open parties only. Each holds names, settings, table state, score and shot list. A copy is written to disk after every shot so a server restart does not end a match. Everything is deleted when the party closes, or after 2 hours without activity.

### 18.6 Privacy

- The server holds no personal data beyond the display name, which is deleted with the party.
- No advertising trackers. Error reports carry no personal details.
- **Clear my data** in Settings removes everything stored in the browser.

---

## 19. Build phases

Each phase ends with something complete and playable. A phase is finished only when its **Done when** list passes.

### Phase 1: The table

*Goal: hitting a ball feels great, and two people can play a proper game on one device.*

**1A. Physics**
- [x] Event-based simulator with sliding, rolling, spin and jumps
- [x] Cue strike with offset, squirt, elevation, chalk wear and miscue
- [x] Jump, swerve and massé shots
- [x] Ball, cushion and pocket collisions
- [x] Rack generator with seeded gaps
- [x] Automated physics and cross-browser tests

**1B. Playing a shot**
- [x] 9 ft table and The Rackhouse room, then 7 ft and 8 ft
- [x] Aim, fine aim, power, spin and elevation on touch and mouse
- [x] Ball in hand
- [x] All five guideline levels
- [x] All six views, with aiming and shooting working fully in each, by touch and by mouse
- [x] Follow and Pocket watching views, and basic replay
- [ ] Full shooting animation in every view, including break, jump, massé, rail and miscue
- [ ] Cue, rack and pocket animation, with realistic bridge hands
- [ ] All chalk effects in [9.4](#94-chalk)
- [ ] First side-by-side comparison with the visual reference
- [x] Impact-based sound and vibration
- [x] Low, Medium and High quality, chosen from the device and changeable in Settings

**Checkpoint: feel test.** Five people play the bare table for 10 minutes each, on their own phones. Keep tuning until at least four want to keep hitting balls. Do not start 1C before this passes.

**1C. A real game**
- [x] Sandbox: move balls, undo, retry, save layouts
- [x] Referee, with 8-ball and 9-ball, Official and House
- [x] Same-device play, 1v1 and teams, both turn styles
- [x] Match flow: lag, race length, shot clock, concede, rematch
- [x] Home, setup, settings and results screens

**Done when**
- All tests in [4.10](#410-physics-acceptance-tests) pass
- Budgets in [9.8](#98-performance-budgets) are met on one mid-range Android phone and one iPhone
- Full 8-ball and 9-ball matches can be completed, with every rule in 11.2 and 11.3 covered by a test
- A new player makes a legal shot within 60 s of opening the site, without help
- A player can jump a ball and curve around one, on touch and on mouse
- The same recorded inputs, played from all six views, give identical results
- A player can finish a full rack in each view without switching
- The table, balls, chalk and hands pass the comparison in [9.1](#91-visual-reference)

### Phase 2: The opponents and the pool hall

*Goal: a complete single-player game that also teaches.*

**2A. AI**
- [x] Shot planner in a background thread
- [x] Five levels, six personalities, human behaviour
- [x] Automated tournaments for tuning
- [x] AI as opponent and teammate

**2B. More ways to play**
- [x] 10-ball, straight pool, cutthroat, killer
- [x] Snooker, with its table and balls
- [x] Real stroke mode

**2C. Teaching and the Fun Table**
- [x] Seven lesson courses
- [x] Coach: miss explanations, suggestions, match review
- [x] At least 20 drills and 20 trick shots
- [x] Fun Table: second solver, all pieces in [14.5](#145-fun-table), and ten ready-made tables
- [x] Practice overlays and ghost comparison

**2D. The hall**
- [ ] Walkable hall as the home screen, with a plain menu for quick access
- [x] Six opponents as full and simple figures, with movement, reactions and captions. Off and not downloaded by default on phones and tablets
- [x] Five more rooms, each with its own table and cloth look
- [x] Colour-blind-friendly ball set
- [x] Jukebox
- [x] Replay studio with video export and photo mode
- [x] Save a match and carry on later
- [x] Offline play and home-screen install

**Done when**
- AI meets the targets in [13.6](#136-acceptance-targets)
- AI never freezes the display, and plans within 3 s on a mid-range phone
- People and rooms pass the comparison in [9.1](#91-visual-reference), and frame rate stays within budget with an opponent on screen
- Every ready-made Fun Table can be completed, and a full table of 30 pieces stays above 30 fps on a mid-range phone
- A phone on default settings never downloads a character model
- Every mode can be finished against AI at every level without a rules error, in 1,000 automated games each
- A beginner who completes Course 1 pots measurably better in the closing test than in the opening one

### Phase 3: The party

*Goal: play with your friends, wherever they are.*

**3A. Rooms**
- [x] Server running shared physics and rules
- [x] Links, codes, QR codes, lobby, host controls
- [x] All modes online, teams up to 4v4, AI in empty seats
- [x] Live cue movement, emotes, spectators
- [x] Reconnection, AI takeover, host handover

**3B. Around the table**
- [x] Running score for the evening, rematch, change of mode without leaving the party
- [ ] Teammate pointing and suggested lines
- [x] Links for layouts, Fun Tables and "try this shot"
- [x] Party lock, remove player, mute

**Done when**
- A friend goes from tapping a link to sitting in the lobby in under 15 s on a phone
- A 4v4 match across phones and computers finishes with every screen showing the same table after every shot
- A match survives a 30 s connection loss, a page refresh and the host leaving
- A match continues after the server restarts
- Nothing about a party remains on the server after it closes
- 200 simultaneous matches run on the chosen server with results returned in under 200 ms, excluding network delay
- Tampered messages cannot change a result

### Phase 4: Polish

*Goal: make it feel finished. No new features.*

- [ ] **Feel:** final tuning of power curve, spin strength, cushions and pockets from recorded play
- [ ] **Visuals:** materials, lighting, room detail, chalk and wear, consistent interface styling, final comparison with the visual reference
- [ ] **Animation:** cue timing, camera easing, transitions, winning moments
- [ ] **Sound:** final recordings, mixing, room acoustics
- [ ] **Performance:** loading, memory, heat and battery on a wide range of phones
- [ ] **AI:** rebalance from watched playtests
- [ ] **First-time experience:** watch 10 new players and fix every point where they hesitate
- [ ] **Accessibility:** full audit against WCAG 2.2 AA
- [ ] **Reliability:** error reporting, load test, server restart test
- [ ] **Launch:** share images, search listing, privacy page, terms, credits and licences

**Done when**
- No known crash, wrong ruling or lost match
- Frame-rate and loading budgets pass on at least 8 real devices, including one low-end Android phone
- At least 8 of 10 new players finish a match, and at least 6 choose to play another

---

## 20. Testing

| Area | Approach |
|---|---|
| Physics | The tests in 4.10 on every change. Compare selected shots with published data and real slow-motion video |
| Rules | A table of situations and expected rulings per mode, including every foul and every choice |
| AI | Nightly automated tournaments, flagged when win rates leave their range |
| Online | Simulated players with delay, loss and disconnections. Checks that all screens agree |
| Interface | Playwright runs of the main flows at phone, tablet and desktop sizes |
| Visuals | Screenshot comparison of fixed scenes at each quality level |
| Devices | iPhone Safari, Android Chrome (low, mid and high), iPad, Windows and Mac browsers |
| People | A feel test at the end of each phase |

---

## 21. Risks

| Risk | Response |
|---|---|
| Physics is correct but doesn't feel good | Feel checkpoint before anything else is built on it. Constants are easy to change |
| The break has many near-simultaneous contacts, which event-based simulation handles least easily | Rack gaps separate contacts. Stress-test 10,000 breaks early and add a dedicated solver for touching clusters if needed |
| Aiming is fiddly on small phones | Fine-aim wheel, magnifier, top-down view and the 7 ft table as phone default. Test on phones from the first week |
| Results differ between devices | Own maths functions, checksums, server has the final word |
| AI feels robotic or unfair | Errors in angle rather than scripted misses, automated tuning, blind tests |
| The scope is large | Every phase ends in a usable game. If time runs short, cut in this order: 5-player cutthroat, the moving Fun Table pieces, extra rooms, video export, snooker |
| Realistic people look stiff or unsettling, or slow phones down | Realistic bodies with slightly simplified faces, low light away from the table, and figures off by default on phones and tablets. Build one opponent fully before making six |
| Rackhouse looks like a copy of its reference | Share the mood only. Own name, characters, rooms, music, wording and code. Review before each release |
| Asset licences | Only original, CC0 or properly licensed assets, recorded in `assets/LICENSES.md`. No real brand names on tables, cues or balls |

---

## 22. Assumptions to confirm

None of these blocks Phase 1.

1. "Mods" in the original idea means **game modes**. If it also means player-made modifications, that is a separate feature to scope.
2. The game is **free**, with no ads or purchases for now.
3. English is the only language at launch.
4. Running the server is the only continuing cost, starting in Phase 3. Phases 1 and 2 can be hosted as a static website.
5. The name is chosen, but still needs a domain and trademark check.

---

## Appendix A: Name

**Chosen: Rackhouse.** A rackhouse is a warehouse where barrels are aged. Here it is also the house where you rack the balls. It sounds like a place to meet friends, suits the party focus, and gives the game its signature room.

*Tagline: "Rack 'em up."*

| Earlier alternative | Meaning | Note |
|---|---|---|
| Long Rail | The long side of the table | Clean and classic, less playful |
| Rail First | Hitting a cushion before the ball | Sounds confident and works as a slogan |
| Kiss Shot | One ball lightly glancing off another | Catchy, but could be misread |

*Dead Stroke*, pool slang for being "in the zone", was rejected because a pool game on itch.io already uses it. A quick web search found no pool game called Rackhouse, Long Rail, Rail First or Kiss Shot. That was not a trademark or domain check.

---

## Appendix B: Where each original idea is covered

| Original idea | Section |
|---|---|
| Real physics: power, impact, randomness, spin | 4 |
| Works on any device, not too heavy on mobile | 6.2, 9.7, 9.8, 18 |
| Looks good, real environment and animation | 9, 10 |
| Multiple modes | 11 |
| Multiple backgrounds | 9.3 |
| Multiple camera angles, with aiming and shooting from each | 8 |
| Shooting animations | 9.6 |
| Practice sandbox | 14.1 |
| Teaching mode | 14.2–14.4 |
| Multiple table sizes and types | 5 |
| Parties that others can join | 15.1 |
| Team against team, taking turns | 12 |
| Proper rules | 11 |
| Guidelines by difficulty, longer for easier levels | 7 |
| Human-like AI with several levels | 13 |
| Style like playpoolwith.me, more realistic and better looking | 9.1 |
| Chalk animations | 9.4, 4.4 |
| Jump shots and other special shots | 4.8 |
| Every feature of playpoolwith.me, except skins and rewards | Appendix D |
| Plain game to play with friends: no achievements, no skins | 2, 16 |
| Our own proper physics, not that game's | 4 |
| Bridges, slides and fun pieces in the sandbox | 14.5, 4.9 |
| No realistic people on phones, quality chosen by device, player can change it | 9.7 |

---

## Appendix C: Sources

- **Pool rules, doubles, shot clock:** [WPA Rules of Play and Regulations, effective 15 September 2025](https://www.hkbilliardsports.org.hk/wp-content/uploads/2026/03/2025.09.15-WPA-Rules-WPA-Regs-NP.pdf), rules 1–7 and regulations 16, 18 and 27
- **Ball, cloth, cushion and tip values:** [Dr. Dave Pool Info: physical property constants](https://drdavepoolinfo.com/?p=2349)
- **Shot speeds:** [Dr. Dave Pool Info: typical ball speeds](https://drdavepoolinfo.com/?p=2486)
- **Squirt and speed:** [Dr. Dave Pool Info: squirt speed effects](https://drdavepoolinfo.com/faq/squirt/speed-effects/)
- **Pocket and cushion dimensions:** [Tournament table and equipment specifications](https://www.poolroom.com/tournament-table-equipment-specifications/), which reproduces WPA figures. Seen as a search summary, so confirm before modelling the pockets
- **Snooker table size:** [WPBSA rules](https://wpbsa.com/rules/), confirmed only from search summaries
- **Visual reference:** [playpoolwith.me](https://playpoolwith.me/), viewed 31 December 2026

---

## Appendix D: Feature check against the visual reference

Every feature found on playpoolwith.me, and where Rackhouse covers it. Skins and rewards are left out by choice, and its physics is deliberately not on this list.

| Feature there | Rackhouse | Section |
|---|---|---|
| 8-ball, 9-ball, snooker | Yes, plus four more modes | 11 |
| Five AI opponents with personalities | Six, each playable at five levels | 13 |
| Two players on one device | Yes, plus teams | 12 |
| Online by room code | Yes, plus links, parties, teams and spectators, with no account | 15 |
| Online against a stranger | **Left out: friends only** | 2 |
| Quick phrases to the other player | Preset emotes | 15.3 |
| Match length, call and aim-help options | Yes, with more levels of each | 7, 11.9 |
| Spin, cue elevation, jump and curve | Yes | 4.8, 6 |
| Chalk that wears off and affects miscues | Yes, with fuller effects | 4.4, 9.4 |
| Safety and push out | Yes | 11.2, 11.3 |
| Walk around the table, crouch, look about | Yes. Eye and Standing views replace crouch | 6.2, 8 |
| Overhead view | Yes | 8 |
| Walkable bar as the menu | Yes | 3 |
| Cellar bar and rooftop | Six rooms | 9.3 |
| Cloth colours per game | **Left out: no skins.** Each room has its own cloth | 5.2 |
| Eight short lessons | Seven courses | 14.2 |
| Practice with one ball, a few, or a full rack | Yes | 14.1 |
| Undo, move balls, ask for advice | Yes | 14.1, 14.3 |
| Trick tables and a builder | Yes, as the Fun Table, with more pieces | 14.5 |
| Daily table | **Left out: plain game** | 2 |
| Replay last shot, share it for others to try | Yes | 8.1 |
| Replay studio with video and photo export | Yes | 8.1 |
| Cue designer, and winning an opponent's cue | **Left out: no skins** | 2 |
| House book of wins and notable shots | **Left out: plain game** | 2 |
| Jukebox | Yes | 10 |
| Fast-forward | Yes | 3 |
| Leave and carry on later | Yes | 3 |
| Three picture settings | Low, Medium, High, chosen from the device, always changeable | 9.7 |
| Sign-in | **Left out.** Nothing needs an account | 2 |
| In-game feedback and problem reports | Yes, from the pause menu, with the last shot attached | 17 |
