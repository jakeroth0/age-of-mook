#!/bin/bash
cd -- "$(dirname -- "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
for runtime in "$(command -v node)" "$HOME"/.nvm/versions/node/v*/bin/node; do
  if [[ -x "$runtime" ]] && "$runtime" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)' 2>/dev/null; then
    "$runtime" --disable-warning=ExperimentalWarning server.mjs --open
    status=$?
    if [[ "$status" != 0 && "$status" != 130 ]]; then read -r -p 'Press Return to close.'; fi
    exit "$status"
  fi
done
echo 'The host computer needs Node.js 24 or newer. Install it from https://nodejs.org and reopen this launcher.'
read -r -p 'Press Return to close.'
exit 1
