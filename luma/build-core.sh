#!/bin/sh
set -eu
cd "$(dirname "$0")"
rustc --edition 2021 --target wasm32-unknown-unknown --crate-type cdylib -O -C panic=abort -C strip=symbols native/src/ink.rs -o src/ink.wasm
