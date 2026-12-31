# Making the rooms and controls

Needs Blender 5.3, Python with numpy, scipy and Pillow, and a folder of ambientCG materials (see ../LICENSES.md).

    blender -b --factory-startup -P rooms.py -- <room> <work dir> <materials dir> 2048 256 bake
    python finish_rooms.py <materials dir> <work dir> ../../apps/web/public <room...>
    blender -b --factory-startup -P hud.py -- <materials dir> <out dir>

`rooms.py` builds a room, `bake.py` works out its light and joins it into one mesh, and `finish_rooms.py` makes the files the game downloads.
