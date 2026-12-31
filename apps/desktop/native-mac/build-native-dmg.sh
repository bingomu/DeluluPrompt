#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NATIVE_DIR="$ROOT_DIR/native-mac"
OUT_DIR="$ROOT_DIR/release-native"
APP_DIR="$OUT_DIR/DeluluPrompt.app"
VERSION="2.3.4"
DMG_PATH="$OUT_DIR/DeluluPrompt-${VERSION}-arm64-native.dmg"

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
  -framework CryptoKit \
  -o "$APP_DIR/Contents/MacOS/DeluluPrompt" \
  "$NATIVE_DIR/DeluluNative.swift"

strip -x "$APP_DIR/Contents/MacOS/DeluluPrompt" || true

echo "4/5 Bundling React UI + icon + Info.plist..."
cp -R "$ROOT_DIR/dist/"* "$APP_DIR/Contents/Resources/web/"
if [ -f "$ROOT_DIR/assets/icon.icns" ]; then
  cp "$ROOT_DIR/assets/icon.icns" "$APP_DIR/Contents/Resources/icon.icns"
elif [ -f "$ROOT_DIR/release/.icon-icns/icon.icns" ]; then
  cp "$ROOT_DIR/release/.icon-icns/icon.icns" "$APP_DIR/Contents/Resources/icon.icns"
fi

cat > "$APP_DIR/Contents/Info.plist" <<EOF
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
  <string>${VERSION}</string>
  <key>CFBundleVersion</key>
  <string>234</string>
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

SIGN_ID="${APPLE_SIGN_IDENTITY:--}"
codesign --force --deep --sign "$SIGN_ID" "$APP_DIR"

echo "5/5 Packing ULFO LZFSE-compressed .dmg..."
STAGE_DIR="$OUT_DIR/dmg-stage"
mkdir -p "$STAGE_DIR"
cp -R "$APP_DIR" "$STAGE_DIR/"
ln -s /Applications "$STAGE_DIR/Applications"
if [ -f "$ROOT_DIR/assets/3分钟上手指南（点我打开）.html" ]; then
  cp "$ROOT_DIR/assets/3分钟上手指南（点我打开）.html" "$STAGE_DIR/"
fi

cat > "$STAGE_DIR/安装说明（首次打开必看）.txt" <<'EOF'
=== DeluluPrompt 妄想提示 · macOS 30 秒安装指南 ===

👉 推荐直接双击同目录的「3分钟上手指南（点我打开）.html」，内含 DeepSeek 充值与 API Key 直达按钮！

第 1 步：把左侧的 DeluluPrompt 拖进右侧 Applications（应用程序）文件夹。

第 2 步：在「应用程序」里双击打开 DeluluPrompt。
  · 若 macOS 提示「无法验证开发者」或「无法打开」：
    1) 先点提示框里的「完成」；
    2) 打开「系统设置 → 隐私与安全性」；
    3) 向下滑到底部，点一下「仍要打开」即可（仅首次需要，以后永远不再弹窗）。

第 3 步：打开后按 ⌥⇧Space（Option + Shift + 空格）随时呼出，
  点右上角齿轮 ⚙️ → 粘贴你的激活码点「激活」（支持离线秒激活）。

第 4 步：配置 DeepSeek API Key（强烈推荐，10 元够用大半年）：
  · 充值网址：https://platform.deepseek.com/top_up
  · 创建 Key：https://platform.deepseek.com/api_keys
  · 在设置页选 DeepSeek → 粘贴 sk-... → 点「保存并测试连接」显示绿色即可！
EOF

hdiutil create \
  -volname "DeluluPrompt ${VERSION}" \
  -srcfolder "$STAGE_DIR" \
  -ov -format ULFO \
  "$DMG_PATH"

rm -rf "$STAGE_DIR"

echo ""
echo "=== DONE! Native Bundle Size Report ==="
du -sh "$APP_DIR/Contents/MacOS/DeluluPrompt" "$APP_DIR" "$DMG_PATH"
