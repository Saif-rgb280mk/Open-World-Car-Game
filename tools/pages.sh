#!/bin/sh
# put the finished build on the gh-pages branch (one commit, history replaced each time)
set -e; cd "$(dirname "$0")/.."; U=$(git remote get-url origin); T=$(mktemp -d); cp -r dist/. "$T"; touch "$T/.nojekyll"; cd "$T"
git init -q -b gh-pages; git config user.name "$(git -C "$OLDPWD" log -1 --format=%an)"; git config user.email "$(git -C "$OLDPWD" log -1 --format=%ae)"; git config http.postBuffer 200000000
git add -A; git commit -q -m "Playable build of Corsavane${1:+

$1}"; git push -f "$U" gh-pages; cd /; rm -rf "$T"
