#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NATIVE_DIR="$ROOT_DIR/native-mac"
OUT_DIR="$ROOT_DIR/release-native"
APP_DIR="$OUT_DIR/DeluluPrompt.app"
DMG_PATH="$OUT_DIR/DeluluPrompt-2.3.3-arm64-native.dmg"

echo "1/5 Building React + Vite frontend (dist/)..."
cd "$ROOT_DIR"
pnpm exec vite build

echo "2/5 Preparing native .app bundle..."
rm -rf "$OUT_DIR"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources/web"

echo "3/5 Compiling native Swift arm64 binary..."
swiftc -O -parse-as-library \
  -module-cache-path /tmp/delulu-swift-cache \
  -target arm64-apple-macosx13.0 \
  -framework AppKit \
  -framework WebKit \
  -framework Carbon \
  -framework ApplicationServices \
  -o "$APP_DIR/Contents/MacOS/DeluluPrompt" \
  "$NATIVE_DIR/DeluluNative.swift"

strip -x "$APP_DIR/Contents/MacOS/DeluluPrompt" || true

echo "4/5 Bundling React UI + icon + Info.plist..."
cp -R "$ROOT_DIR/dist/"* "$APP_DIR/Contents/Resources/web/"
if [ -f "$ROOT_DIR/release/mac-arm64/DeluluPrompt.app/Contents/Resources/icon.icns" ]; then
  cp "$ROOT_DIR/release/mac-arm64/DeluluPrompt.app/Contents/Resources/icon.icns" "$APP_DIR/Contents/Resources/icon.icns"
fi

cat > "$APP_DIR/Contents/Info.plist" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>DeluluPrompt</string>
  <key>CFBundleIconFile</key>
  <string>icon</string>
  <key>CFBundleIdentifier</key>
  <string>com.genzo.deluluprompt</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>DeluluPrompt</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>2.3.3</string>
  <key>CFBundleVersion</key>
  <string>233</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsArbitraryLoads</key>
    <true/>
  </dict>
</dict>
</plist>
EOF

codesign --force --deep --sign - "$APP_DIR"

echo "5/5 Packing ULFO LZFSE-compressed .dmg..."
STAGE_DIR="$OUT_DIR/dmg-stage"
mkdir -p "$STAGE_DIR"
cp -R "$APP_DIR" "$STAGE_DIR/"
ln -s /Applications "$STAGE_DIR/Applications"

hdiutil create \
  -volname "DeluluPrompt 2.3.3" \
  -srcfolder "$STAGE_DIR" \
  -ov -format ULFO \
  "$DMG_PATH"

rm -rf "$STAGE_DIR"

echo ""
echo "=== DONE! Native Bundle Size Report ==="
du -sh "$APP_DIR/Contents/MacOS/DeluluPrompt" "$APP_DIR" "$DMG_PATH"
