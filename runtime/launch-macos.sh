#!/bin/sh
# OpenDeck executes this from the installed plugin directory; never source data.
set -eu
root=$(CDPATH= cd -- "$(/usr/bin/dirname -- "$0")" && pwd -P)
if ! IFS= read -r node < "$root/runtime-node-path"; then
  printf '%s\n' 'Run the Herdr M18 installer to configure its Node.js executable.' >&2
  exit 1
fi
case "$node" in /*) ;; *) printf '%s\n' 'Invalid Node.js path.' >&2; exit 1;; esac
if [ ! -f "$node" ] || [ ! -x "$node" ]; then
  printf '%s\n' 'Configured Node.js executable has moved. Reconfigure Herdr M18.' >&2
  exit 1
fi
exec "$node" "$root/plugin.mjs" "$@"
