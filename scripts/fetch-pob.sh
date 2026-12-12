#!/usr/bin/env bash
# Kept for callers of the old name; the script itself is scripts/fetch-pob.mjs (Linux and Windows).
exec node "$(dirname "$0")/fetch-pob.mjs" "$@"
