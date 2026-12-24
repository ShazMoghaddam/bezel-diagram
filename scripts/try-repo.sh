#!/usr/bin/env bash
# Writes and draws a few drafts of a repo, for the "Try a repo" workflow.
#   REPO=owner/name MODEL=... DRAFTS=2 bash scripts/try-repo.sh <the repo's folder> <results folder>
set -euo pipefail

folder="$1"
results="$2"
summary="${GITHUB_STEP_SUMMARY:-/dev/stdout}"
mkdir -p "$results"

# Which version was read, so the quotes can be checked against the same code later.
{
  echo "repo: $REPO"
  echo "commit: $(git -C "$folder" rev-parse HEAD)"
  echo "model: $MODEL"
} | tee "$results/about.txt"

worked=0
for ((draft = 1; draft <= DRAFTS; draft++)); do
  file="$results/draft-$draft.yml"
  notes="$results/draft-$draft-notes.md"
  # One failed draft shouldn't throw away the ones that worked, as they've been paid for.
  if node dist/cli.js draft "$file" --repo "$folder" --link "https://github.com/$REPO" --model "$MODEL" --notes "$notes" &&
    node dist/cli.js draw "$file" --out "$results/draft-$draft"; then
    worked=$((worked + 1))
    { echo "# Draft $draft"; echo; cat "$notes"; echo; } >> "$summary"
  else
    echo "Draft $draft failed. The log says why." | tee -a "$summary"
  fi
done
[ "$worked" -gt 0 ]
