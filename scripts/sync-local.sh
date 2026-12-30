#!/usr/bin/env bash
# One-shot by default. Watch mode never stages or commits files.
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
branch=$(git branch --show-current)
case "$branch" in
  main|feature/accounting-loyalty|feature/hmtp-operations-suite|feature/hmtp-erp-controls|feature/hmtp-frontend-review|feature/hmtp-frontend-architecture|feature/genx-tread-saas-standards|feature/genx-tread-link-alignment) ;;
  *) echo 'Stopped. Switch to main or an HMTP feature branch first.' >&2; exit 1 ;;
esac
watch=false
publish=false
for arg in "$@"; do
  case "$arg" in
    --watch) watch=true ;;
    --push) publish=true ;;
    *) echo "Usage: bash scripts/sync-local.sh [--watch] [--push]" >&2; exit 2 ;;
  esac
done

if [[ "$branch" == main ]] && "$publish"; then
  echo 'Main sync is pull-only. Publish reviewed changes through a feature branch.' >&2
  exit 2
fi

verify_remote() {
  case "$1" in
    https://github.com/Hasitha3513/TyreShop|https://github.com/Hasitha3513/TyreShop.git|git@github.com:Hasitha3513/TyreShop.git) ;;
    *) echo 'Stopped. Check the TyreShop origin URL.' >&2; exit 1 ;;
  esac
}
check_worktree() {
  if [[ "$(git branch --show-current)" != "$branch" ]]; then
    echo "Stopped. Switch to $branch first." >&2
    exit 1
  fi
  verify_remote "$(git remote get-url origin)"
  if "$publish"; then verify_remote "$(git remote get-url --push --all origin)"; fi
  local changes
  changes=$(git status --porcelain) || exit 1
  if [[ -n "$changes" ]]; then
    echo 'Local changes present. Sync paused.'
    return 1
  fi
}
sync_branch() {
  check_worktree || return 1
  git fetch --quiet --no-tags origin "refs/heads/$branch:refs/remotes/origin/$branch" || return 1
  check_worktree || return 1
  local remote local_commit
  remote=$(git rev-parse "refs/remotes/origin/$branch") || exit 1
  local_commit=$(git rev-parse HEAD) || exit 1
  if [[ "$local_commit" == "$remote" ]]; then
    if ! "$watch"; then echo "In sync at $remote"; fi
  elif git merge-base --is-ancestor "$local_commit" "$remote"; then
    git merge --ff-only "$remote" || exit 1
  elif git merge-base --is-ancestor "$remote" "$local_commit"; then
    if "$publish"; then
      git push origin "$local_commit:refs/heads/$branch" || return 1
    elif [[ "$branch" == main ]]; then
      echo 'Main has local commits. Review them before synchronising.' >&2
      exit 1
    else
      echo 'Local commits ahead. Use --push to publish them.' >&2
      return 1
    fi
  else
    echo 'Stopped. Histories differ. Review the commits before merging.' >&2
    exit 1
  fi
}
if "$watch"; then
  echo "Watching $branch every 60 seconds. Push committed work: $publish. Press Ctrl+C to stop."
  while true; do
    sync_branch || echo 'Retrying in 60 seconds.' >&2
    sleep 60
  done
else
  sync_branch
fi
