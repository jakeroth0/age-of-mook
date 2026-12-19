#!/bin/bash
cd -- "$(dirname -- "$0")" || exit 1
game="$PWD/Age-of-Mook.html"
# Let Foundation quote spaces, Unicode and reserved characters in the path.
url="$(/usr/bin/osascript -l JavaScript -e 'ObjC.import("Foundation"); function run(args){ return $.NSURL.fileURLWithPath(args[0]).absoluteString.js }' "$game" 2>/dev/null)"
if [[ "$url" == file://* ]]; then
  for app in "Google Chrome" "Microsoft Edge" "Brave Browser"; do
    if /usr/bin/open -na "$app" --args "--app=$url" 2>/dev/null; then exit 0; fi
  done
fi
/usr/bin/open "$game"
