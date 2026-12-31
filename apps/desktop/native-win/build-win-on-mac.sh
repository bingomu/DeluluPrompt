#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WIN_DIR="$ROOT_DIR/native-win"
OUT_DIR="$ROOT_DIR/release-win"
PUB_DIR="$WIN_DIR/publish"
VERSION="2.3.4"
ZIP_PATH="$OUT_DIR/DeluluPrompt-${VERSION}-win-x64-portable.zip"

DOTNET_BIN="${DOTNET_BIN:-$(command -v dotnet || echo /opt/homebrew/opt/dotnet@8/bin/dotnet)}"
if [ ! -x "$DOTNET_BIN" ]; then
  echo "ERROR: dotnet not found. Install via: brew install dotnet@8"
  exit 1
fi

echo "1/3 Ensuring React + Vite frontend (dist/) is built..."
cd "$ROOT_DIR"
pnpm exec vite build

echo "2/3 Cross-compiling Native WebView2 Windows x64 binary..."
rm -rf "$PUB_DIR" "$OUT_DIR"
mkdir -p "$OUT_DIR"
"$DOTNET_BIN" publish "$WIN_DIR/DeluluPrompt.csproj" \
  -c Release \
  -r win-x64 \
  --self-contained false \
  -p:EnableWindowsTargeting=true \
  -o "$PUB_DIR"

echo "3/3 Bundling React UI + 3-minute HTML guide into portable ZIP..."
cp -R "$ROOT_DIR/dist" "$PUB_DIR/web"
cp "$ROOT_DIR/assets/3分钟上手指南（点我打开）.html" "$PUB_DIR/"

cd "$PUB_DIR"
zip -rq "$ZIP_PATH" .

echo ""
echo "=== DONE! Windows Native Bundle Size Report ==="
du -sh "$PUB_DIR/DeluluPrompt.exe" "$ZIP_PATH"
