#!/bin/sh
set -eu
cd "$(dirname "$0")"
app="$PWD/Pencil Kart.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/Game"
xcrun clang -O2 -Wall -Wextra -Wno-unused-parameter -fobjc-arc -mmacosx-version-min=10.15 -framework Cocoa -framework WebKit -framework AVFoundation -framework CoreMedia -framework CoreVideo -framework CoreImage -framework QuartzCore Sources/main.m Sources/PaperCamera.m -o "$app/Contents/MacOS/PencilKart"
cp Sources/Info.plist "$app/Contents/Info.plist"
cp Game/*.js Game/*.css Game/*.html "$app/Contents/Resources/Game/"
cp Sources/Kart.icns "$app/Contents/Resources/"
codesign --force --sign - "$app"
