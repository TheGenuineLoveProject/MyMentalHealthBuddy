#!/usr/bin/env bash
set -euo pipefail
umask 077

commit=9a732c8145a9d5b18ab030382e6c342c2ecab43b
candidate=/tmp/mmhb-qualification.gzxQ0f3T
manifest_hash=b6efa8b2c60a30156a6d0aef2f733693475cb59cfb3bb90b399aa4cb1caa89e7
lock_hash=2a9881c946c5621554ff5244621f13df820379a0dd07b3b2f8423ec4cdfdf0f4
root="$(git rev-parse --show-toplevel)"

bundle="$(mktemp -d /tmp/mmhb-staging-source.XXXXXXXX)"
mkdir "$bundle/source"
git -C "$root" archive --format=tar --output="$bundle/base.tar" "$commit"
tar -xf "$bundle/base.tar" -C "$bundle/source"
rm "$bundle/base.tar"
cp "$candidate/package-lock.json" "$bundle/source/package-lock.json"
(
  cd "$bundle/source"
  printf '%s  package.json\n%s  package-lock.json\n' "$manifest_hash" "$lock_hash" |
    sha256sum -c -
)
tar -czf "$bundle/mmhb-staging-source.tar.gz" -C "$bundle/source" .
printf 'BASE_COMMIT=%s\nSTAGING_ARCHIVE=%s\n' "$commit" "$bundle/mmhb-staging-source.tar.gz"
sha256sum "$bundle/mmhb-staging-source.tar.gz"
