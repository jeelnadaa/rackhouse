# Rackhouse design

Home and settings screens. The gameplay screen is only a placeholder.

![Home screen](screenshots/home.jpg)

| Screen | File |
|---|---|
| Home | `Main.dc.html`, and `PhoneHome.dc.html` for the phone view |
| Settings | `Settings.dc.html`, `PhoneSettings.dc.html`, `PhoneGraphics.dc.html` |
| Gameplay placeholder | `Table.dc.html`, `PhoneTable.dc.html` |

## The idea

A barrel warehouse at night. **The barrels are the menu:** Play, Friends, Practice, Rooms, Music and Settings are stencilled on the barrel heads.

- **Colours:** charred oak `#120f0d`, chalk white `#eceeec`, copper `#d9956a`, and one accent, chalk blue `#7cc0e8`
- **Type:** Big Shoulders Stencil for titles, Instrument Sans for everything else
- **Controls:** switches and sliders use a cue ball as the handle
- All colours and controls are in `rack.css`, and all movement is in `motion.css`

## Movement

| # | Where | What happens |
|---|---|---|
| M-01 | Opening | The lamps switch on one by one, then the sign and barrel words are sprayed on. About 1.4 s, and every button works throughout |
| M-02 | Room | Dust drifts, lamps glow softly, and bars bounce beside the playing track. The pause button stops all of it |
| M-03 | Mouse | The view leans slightly and a warm light follows. Not on touch screens |
| M-04 | Barrels | Hover or keyboard focus rolls the barrel and draws a chalk ring. A press pushes it in |
| M-05 | Buttons | Lift, shine and press. The 8-ball on Play now rolls |
| M-06 | Panels | Contents arrive one after another. Panels leave faster than they arrive |
| M-07 | Controls | Choices pop, switch balls roll, slider balls grow when held |
| M-08 | Settings | The highlight glides between sections and rows rise in |
| M-09 | Any tap | A puff of chalk dust |

If a device asks for less motion, or **Reduce motion** is on in Settings, movement is off, colours still change, and everything is visible at once.

## See it

```
python -m http.server 8000 --directory design
```

Then open http://localhost:8000/Main.dc.html

## Test it

Needs Python with Playwright.

```
python design/tests/behaviour.py design
python design/tests/motion.py design
python design/tests/layout.py design <folder for screenshots>
```

Run `motion.py` by itself. It measures frame rate, and other heavy work on the machine makes it fail.

## The pictures

The room is a 3D scene made in Blender by `render/scene.py`, with ball textures from `render/tex.py`. Nothing in it is copied or downloaded. They are design pictures. The game will draw its own room live.

```
python design/render/tex.py
blender -b --factory-startup -P design/render/scene.py -- wide out.png 2240 1400 90
```
