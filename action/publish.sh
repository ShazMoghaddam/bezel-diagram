#!/usr/bin/env bash
# Commits the redrawn pictures and leaves the comment. Run by action.yml, which sets everything it needs.
# Only the two pictures and the README can ever be committed.
set -euo pipefail

marker='<!-- bezel-diagram:comment -->'
bot='github-actions[bot]'

cat "$COMMENT" >> "$GITHUB_STEP_SUMMARY"
if [ "$RESULT" = warnings ]; then
  echo "::warning title=Bezel Diagram::The diagram may need a look. The details are in the summary."
fi

files=()
for file in "$PICTURES/diagram-light.svg" "$PICTURES/diagram-dark.svg" ${README:+"$README"}; do
  if [ -f "$file" ]; then files+=("$file"); fi
done
if [ ${#files[@]} -gt 0 ]; then git add -- "${files[@]}"; fi

if [ "$CAN_WRITE" != true ]; then
  if ! git diff --cached --quiet; then
    echo "The picture needs redrawing. Run \`bezel-diagram draw\` and commit the result." >> "$GITHUB_STEP_SUMMARY"
  fi
  exit 0
fi

if ! git diff --cached --quiet; then
  git config user.name "$bot"
  git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git commit --quiet -m "Redraw the diagram" -m "Drawn by Bezel Diagram from the YAML file."
  # The token goes in through the environment, so it's never saved to disk or shown in a list of running commands.
  auth=$(printf 'x-access-token:%s' "$GH_TOKEN" | base64 | tr -d '\n')
  echo "::add-mask::$auth"
  export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=http.https://github.com/.extraheader GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $auth"
  if git push --quiet origin "HEAD:refs/heads/$BRANCH"; then
    echo "Redrew the diagram and committed it to \`$BRANCH\`." >> "$GITHUB_STEP_SUMMARY"
    # A commit made by a workflow doesn't start other workflows, but running one by hand does.
    if [ -n "$CHECKS" ]; then
      gh workflow run "$CHECKS" --ref "$BRANCH" || echo "::warning title=Bezel Diagram::Couldn't start $CHECKS. It needs a workflow_dispatch trigger, and this workflow needs actions: write."
    fi
  else
    echo "::warning title=Bezel Diagram::Couldn't commit the new picture. If the branch has just changed, the next run will sort it out. Otherwise, check this workflow has contents: write."
  fi
  unset GIT_CONFIG_COUNT GIT_CONFIG_KEY_0 GIT_CONFIG_VALUE_0
fi

# One comment per pull request: added at the first warning, then kept up to date. No warnings means no comment.
if [ -n "$PULL_REQUEST" ]; then
  comment() {
    local id
    id=$(gh api --paginate "repos/$GH_REPO/issues/$PULL_REQUEST/comments" \
      --jq ".[] | select(.user.login == \"$bot\" and (.body | startswith(\"$marker\"))) | .id" | head -n 1)
    if [ -n "$id" ]; then
      gh api --silent --method PATCH "repos/$GH_REPO/issues/comments/$id" -F "body=@$COMMENT"
    elif [ "$RESULT" = warnings ]; then
      gh api --silent --method POST "repos/$GH_REPO/issues/$PULL_REQUEST/comments" -F "body=@$COMMENT"
    fi
  }
  comment || echo "::warning title=Bezel Diagram::Couldn't comment on the pull request. Check this workflow has pull-requests: write."
fi
