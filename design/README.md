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
- All colours and controls are in `rack.css`

## See it

```
python -m http.server 8000 --directory design
```

Then open http://localhost:8000/Main.dc.html

## Test it

Needs Python with Playwright.

```
python design/tests/behaviour.py design
python design/tests/layout.py design <folder for screenshots>
```

## The pictures

The room is a 3D scene made in Blender by `render/scene.py`, with ball textures from `render/tex.py`. Nothing in it is copied or downloaded. They are design pictures. The game will draw its own room live.

```
python design/render/tex.py
blender -b --factory-startup -P design/render/scene.py -- wide out.png 2240 1400 90
```
