#!/bin/zsh
# The companion loads Keychain and offers native entry in Narration settings.
set -eu
cd -- "${0:A:h}"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit(major>24||major===24&&minor>=2?0:1)'; then
  print -u2 'Install Node.js 24.2 or later to use the local companion.'
  exit 1
fi
exec node ./library/server.mjs --open
