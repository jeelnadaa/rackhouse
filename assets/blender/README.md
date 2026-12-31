# Making the rooms, people and controls

Needs Blender 5.3, Python with numpy, scipy and Pillow, and a folder of ambientCG materials. The people also need the MPFB add-on and the MakeHuman system assets. See [../LICENSES.md](../LICENSES.md) for where each comes from.

    bash make_rooms.sh  <materials dir> <work dir> [room...]
    bash make_people.sh <MPFB profile dir> <work dir> [name...]
    blender -b --factory-startup -P hud.py -- <materials dir> <out dir>

`rooms.py` builds a room, `bake.py` works out its light and joins it into one mesh, and `finish_rooms.py` makes the files the game downloads.
