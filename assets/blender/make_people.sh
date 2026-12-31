# bash make_people.sh <MPFB profile dir> <work dir> [name...]   Three at a time.
cd "$(dirname "$0")/../.."; export BLENDER_USER_RESOURCES=$(cygpath -am "$1"); O=$(cygpath -am "$2"); shift 2; mkdir -p "$O" apps/web/public/people; T="node node_modules/@gltf-transform/cli/bin/cli.js"
one(){ "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P assets/blender/people.py -- $1 "$O" > "$O/$1.log" 2>&1; grep -E "PEOPLE.*(height|removed)|Error" "$O/$1.log" | cut -c1-70; $T webp "$O/$1.glb" "$O/$1_w.glb" --quality 84 > /dev/null && $T meshopt "$O/$1_w.glb" "apps/web/public/people/$1.glb" > /dev/null; }
export -f one; export O T; printf '%s\n' ${@:-nora tico priya ace silas jun you_a you_b} | xargs -P 3 -I{} bash -c 'one {}'
