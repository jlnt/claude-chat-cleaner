#!/bin/bash
# Package the extension.  Needs only bash, jq & zip.
#
#   package.sh <output.zip>          Dev build for "Load unpacked", named
#                                    "… (Dev)" to tell it from the Store
#                                    version.
#   package.sh --store <output.zip>  Chrome Web Store build.
#   --version <version>              Use this version instead of
#                                    manifest.json's (e.g. for dev builds).
#
# manifest.json goes at the root of the zip: unzip tools then produce one
# folder to pick in "Load unpacked", and the Web Store requires it.
set -euo pipefail
store=false
version=
while [[ ${1:-} == --* ]]; do
  case $1 in
    --store) store=true; shift ;;
    --version) version=$2; shift 2 ;;
    *) echo "unknown option $1" >&2; exit 1 ;;
  esac
done
cd "$(dirname "$0")/.."
out=$(realpath -m "$1")
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

cp LICENSE README.md PRIVACY.md extension/background.js extension/cleaner.js "$tmp/"
mkdir "$tmp/icons"
cp extension/icons/*.png "$tmp/icons/"

filter=.
if ! $store; then
  filter="$filter | .name += \" (Dev)\""
fi
if [[ -n $version ]]; then
  filter="$filter | .version = \$version"
fi
jq --arg version "$version" "$filter" extension/manifest.json > "$tmp/manifest.json"

rm -f "$out"
(cd "$tmp" && zip -qr "$out" .)
echo "$out"
