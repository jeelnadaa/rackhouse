# bash make_rooms.sh <materials dir> <work dir> [room...]   Two at a time.
cd "$(dirname "$0")/../.."; export M=$(cygpath -am "$1") O=$(cygpath -am "$2"); shift 2; R=${@:-rackhouse cornerbar basement arena rooftop snookerclub}
one(){ "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P assets/blender/rooms.py -- $1 "$O" "$M" 2048 256 bake > "$O/$1.log" 2>&1; grep -E "BAKE.* done|Error" "$O/$1.log"; }
export -f one; printf '%s\n' $R | xargs -P 2 -I{} bash -c 'one {}'; python assets/blender/finish_rooms.py "$M" "$O" apps/web/public $R; echo finished
