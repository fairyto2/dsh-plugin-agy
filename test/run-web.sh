#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."

mkdir -p .work
run_dir=${DSH_TEST_RUN_DIR:-$(mktemp -d "$PWD/.work/workflow-XXXXXX")}
export DSH_HOME="$run_dir/dsh-home"
export DSH_TEST_LAUNCH_LOG="$run_dir/launch.log"
export PATH="$PWD/test/support:$PATH"
if [[ "$(command -v agy)" != "$PWD/test/support/agy" ]]; then
  echo '缺少可执行的 ACP 测试模型。' >&2
  exit 1
fi

if [[ ! -d "$DSH_HOME/profiles/web" ]]; then
  dsh plugin --profile web add "${DSH_TEST_PLUGIN_DIR:-$PWD}"
fi
dsh web --no-open --port "${DSH_TEST_PORT:-38144}" > "$DSH_TEST_LAUNCH_LOG" 2>&1 &
server_pid=$!
stop_server() {
  kill "$server_pid" 2>/dev/null || true
  wait "$server_pid" 2>/dev/null || true
}
trap stop_server EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for ((i = 0; i < 120; i++)); do
  if grep -q 'http://127.0.0.1:.*?token=' "$DSH_TEST_LAUNCH_LOG"; then
    if (( $# == 0 )); then
      set -- test/integration.test.mjs test/web.test.mjs test/activity.test.mjs test/image-command.test.mjs
    fi
    node --test --test-concurrency=1 "$@"
    exit 0
  fi
  if ! kill -0 "$server_pid" 2>/dev/null; then break; fi
  sleep 1
done
echo "DSH 测试服务未就绪，启动日志位于 $DSH_TEST_LAUNCH_LOG" >&2
exit 1
