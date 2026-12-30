#!/usr/bin/env bash
# Search the rendered pages of a running site for text that must stay private.
# Usage: web/tests/leaks.sh http://localhost:3000 "01712345678" "Some Name" ...
set -u
base=$1; shift
found=0
paths=$( { printf '%s\n' / /detector /deal /database '/database?kind=stories' /map '/map?district=dhaka' /research /report /vault /tracker /stories /latest /videos "/videos?kind=post" /aether /library /cases /learn /emergency /alerts /guardian /search /pages/about /pages/privacy /pages/terms /pages/moderation /pages/corrections
  curl -s "$base/sitemap.xml" | grep -o '<loc>[^<]*' | sed 's/<loc>https\?:\/\/[^/]*//' | grep . ; } | sort -u)
for path in $paths; do
  page=$(curl -s "$base$path")
  for secret in "$@"; do
    if grep -qF -- "$secret" <<<"$page"; then echo "LEAK: $path"; found=1; fi
  done
done
[ $found = 0 ] && echo "No leaks on $(wc -w <<<"$paths") pages."
exit $found
