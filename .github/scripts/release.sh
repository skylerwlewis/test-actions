#!/usr/bin/env bash
# Releases the checked-out commit as the next version.
#
# Usage: release.sh <patch|minor|major>
#
# Requires: HEAD is the tip of main on origin, all tags are fetched, and origin
# is writable.
# Effect: pushes a new vX.Y.Z tag and points vX.Y and vX at the same commit.
# The push is atomic, so a failure leaves every tag unchanged.
set -euo pipefail

fail() {
  echo "::error::$*"
  exit 1
}

bump=${1:-}
version_pattern='^v[0-9]+\.[0-9]+\.[0-9]+$'
head=$(git rev-parse HEAD)

# GITHUB_TOKEN may only push a tag whose workflow files match a branch tip, so
# an older commit on main would be rejected with a misleading permission error.
main=$(git ls-remote origin refs/heads/main | cut -f1)
[[ "$head" == "$main" ]] ||
  fail "Releases must be run from the tip of main ($main), but this run is at $head. Start a new run on main."

released=$(git tag --points-at HEAD | grep -E "$version_pattern" || true)
[[ -z "$released" ]] || fail "$head is already released as $released."

latest=$(git tag --list --sort=version:refname | grep -E "$version_pattern" | tail -n 1 || true)
[[ -n "$latest" ]] || fail "No existing vX.Y.Z tag to increase."
IFS=. read -r major minor patch <<< "${latest#v}"

case "$bump" in
  patch) patch=$((patch + 1)) ;;
  minor) minor=$((minor + 1)) patch=0 ;;
  major) major=$((major + 1)) minor=0 patch=0 ;;
  *) fail "Expected patch, minor, or major, but got '$bump'." ;;
esac

full_tag="v$major.$minor.$patch"
minor_tag="v$major.$minor"
major_tag="v$major"

# Only the moving tags are forced; an existing vX.Y.Z must never be replaced.
git push --atomic origin \
  "$head:refs/tags/$full_tag" \
  "+$head:refs/tags/$minor_tag" \
  "+$head:refs/tags/$major_tag"

echo "Released \`$full_tag\` (previously \`$latest\`): \`$full_tag\`, \`$minor_tag\`, and \`$major_tag\` now point to $head." |
  tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
