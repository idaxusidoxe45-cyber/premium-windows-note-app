#!/bin/sh
set -eu
cd "$(dirname "$0")"
sh build-core.sh
npx tsc --noEmit
npm run build
(cd native && cargo build --locked --release --target x86_64-pc-windows-gnu)
mkdir -p ../release ../public
cp dist/index.html ../release/editor.html
rm -f ../public/Luma-Ink-Windows-x64.zip ../public/Luma-Source.zip
zip -qj ../public/Luma-Ink-Windows-x64.zip native/target/x86_64-pc-windows-gnu/release/luma-ink.exe HARDWARE_TEST_CHECKLIST.md README.md
zip -qr ../public/Luma-Source.zip *.md *.sh *.ts *.json *.mjs index.html src native/src native/Cargo.*
unzip -tq ../public/Luma-Source.zip
unzip -tq ../public/Luma-Ink-Windows-x64.zip
