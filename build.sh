#!/bin/bash
set -euo pipefail
if [ "$#" -ne 2 ] || [[ "$2" != *.app ]]; then
  echo "用法：$0 网页目录 输出.app" >&2; exit 2
fi
here="$(cd "$(dirname "$0")" && pwd -P)"
site="$(cd "$1" && pwd -P)"
mkdir -p "$(dirname "$2")"
dst="$(cd "$(dirname "$2")" && pwd -P)/$(basename "$2")"
[ -s "$site/index.html" ] || { echo "缺少 $site/index.html" >&2; exit 2; }
name=弦拍
identifier=local.xianpai.Canon
flags=(-O)
if [[ "${XIANPAI_TEST_BUILD:-}" == 1 ]]; then
  identifier=local.xianpai.Canon.WebTest190
  flags=(-D WEB_TEST)
fi
if [ -e "$dst" ]; then
  info="$dst/Contents/Info.plist"
  if [ -L "$dst" ] || [ ! -s "$info" ] || [ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$info")" != "$identifier" ]; then
    echo "拒绝覆盖其他文件或应用：$dst" >&2; exit 1
  fi
fi
scratch="$(mktemp -d "$(dirname "$dst")/.xianpai-build.XXXXXXXX")"
trap 'if [ -d "$scratch/previous.app" ] && [ ! -e "$dst" ]; then mv "$scratch/previous.app" "$dst"; fi; rm -rf "$scratch"' EXIT
app="$scratch/$name.app"
resources="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$resources/site"
/usr/bin/rsync -rL --exclude='.DS_Store' --exclude='.xianpai-build.*' "$site/" "$resources/site/"
# The repository stores Canon in two pieces. Restore it inside the staged
# app so building does not modify the checkout or require a network connection.
if [ ! -s "$resources/site/film.mp4" ]; then
  cat "$here/media/film.mp4.aa" "$here/media/film.mp4.ab" > "$resources/site/film.mp4"
  (cd "$resources/site" && echo '4ec7682da25ae6a1b8ffdbc3604e8a7b18013c9cc700e660936fdd72efdbad8b  film.mp4' | /usr/bin/shasum -a 256 -c -)
fi
for movie in film hotel merry; do
  [ -s "$resources/site/$movie.mp4" ] || { echo "缺少 $movie.mp4" >&2; exit 1; }
done
if [ -n "$(find "$resources/site" -type l -print -quit)" ]; then
  echo "应用中仍有未展开的符号链接" >&2; exit 1
fi
icon=""
if [ -s "$here/AppIcon.icns" ]; then
  cp "$here/AppIcon.icns" "$resources/"
  icon='<key>CFBundleIconFile</key><string>AppIcon.icns</string>'
fi
cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleDevelopmentRegion</key><string>zh_CN</string>
<key>CFBundleLocalizations</key><array><string>zh-Hans</string></array>
<key>CFBundleName</key><string>$name</string>
<key>CFBundleDisplayName</key><string>$name</string>
<key>CFBundleExecutable</key><string>Xianpai</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIdentifier</key><string>$identifier</string>
<key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
<key>CFBundleShortVersionString</key><string>3.1.0</string>
<key>CFBundleVersion</key><string>20</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.music</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSCameraUsageDescription</key><string>仅在你主动勾选录像并开始录制时，用摄像头记录自己的动作，以便本机对照。</string>
<key>NSMicrophoneUsageDescription</key><string>主动开始调音或录音时，使用麦克风在本机分析琴声。</string>
<key>NSPrincipalClass</key><string>NSApplication</string>
$icon
</dict></plist>
PLIST
/usr/bin/plutil -lint "$app/Contents/Info.plist" >/dev/null
/usr/bin/xcrun swiftc -target arm64-apple-macosx13.0 "${flags[@]}" -framework AppKit -framework WebKit "$here/main.swift" "$here/OnlineVideo.swift" -o "$app/Contents/MacOS/Xianpai"
/usr/bin/codesign --force --sign - --timestamp=none "$app"
/usr/bin/codesign --verify --strict --deep "$app"
if [ -e "$dst" ]; then mv "$dst" "$scratch/previous.app"; fi
mv "$app" "$dst"
echo "$dst"
