#!/usr/bin/env bash
set -euo pipefail
SITE_DIR="$(cd "$(dirname "$0")" && pwd)"
MESSAGE="${1:-Update Gatita News}"

if [ ! -d "$SITE_DIR/.git" ]; then
  git -C "$SITE_DIR" init -b main
  git -C "$SITE_DIR" remote add origin https://github.com/gatitotech/news.git
fi

git -C "$SITE_DIR" add -A
if git -C "$SITE_DIR" diff --cached --quiet; then
  echo "No Gatita News changes to push."
  exit 0
fi

git -C "$SITE_DIR" diff --cached --check
git -C "$SITE_DIR" commit -m "$MESSAGE"
git -C "$SITE_DIR" push -u origin main
