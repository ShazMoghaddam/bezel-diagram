#!/usr/bin/env bash
# Puts the draft on a new branch and links to where you open the pull request. Run by action.yml.
# Only the YAML file and the two pictures can ever be committed, and an existing branch is never touched.
set -euo pipefail

cat "$NOTES" >> "$GITHUB_STEP_SUMMARY"

bot='github-actions[bot]'
git config user.name "$bot"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -- "$FILE" "$PICTURES/diagram-light.svg" "$PICTURES/diagram-dark.svg"
git commit --quiet -m "Draft the repo diagram" -m "Written by AI with Bezel Diagram. Every arrow still needs checking by a person."

# The token goes in through the environment, so it's never saved to disk or shown in a list of running commands.
auth=$(printf 'x-access-token:%s' "$GH_TOKEN" | base64 | tr -d '\n')
echo "::add-mask::$auth"
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=http.https://github.com/.extraheader GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $auth"

# An empty expected value means "only if this branch doesn't exist yet".
if ! git push --quiet --force-with-lease="refs/heads/$BRANCH:" origin "HEAD:refs/heads/$BRANCH"; then
  {
    echo "**The draft couldn't be saved to \`$BRANCH\`.** If that branch already exists, delete it. Otherwise, check this workflow has \`contents: write\`."
    echo
    echo "Here's the draft, so it isn't wasted:"
    echo
    echo '~~~~~~yaml'
    cat "$FILE"
    echo '~~~~~~'
  } >> "$GITHUB_STEP_SUMMARY"
  echo "::error title=Bezel Diagram::Couldn't push the branch. The draft is in the summary."
  exit 1
fi

echo "**[Open the pull request]($REPO_LINK/compare/$MAIN...$BRANCH?expand=1)**, then check the draft there." >> "$GITHUB_STEP_SUMMARY"
echo "::notice title=Bezel Diagram::The draft is on $BRANCH. The summary has a link to open the pull request."
