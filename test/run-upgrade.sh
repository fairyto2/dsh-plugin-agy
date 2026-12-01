#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."

mkdir -p .work
DSH_TEST_RUN_DIR=$(mktemp -d "$PWD/.work/upgrade-XXXXXX")
export DSH_TEST_RUN_DIR
export DSH_TEST_PLUGIN_DIR="$DSH_TEST_RUN_DIR/plugin"
mkdir "$DSH_TEST_PLUGIN_DIR"
files=(package.json index.mjs host client locale icon.svg cordis.patch.yml)
git archive 2be3e6fe19603dffe30a187e3a205ae713fb847f "${files[@]}" | tar -x -C "$DSH_TEST_PLUGIN_DIR"
DSH_TEST_UPGRADE_STAGE=legacy bash test/run-web.sh test/upgrade.test.mjs
cp -R "${files[@]}" "$DSH_TEST_PLUGIN_DIR/"
DSH_TEST_UPGRADE_STAGE=current bash test/run-web.sh test/upgrade.test.mjs
