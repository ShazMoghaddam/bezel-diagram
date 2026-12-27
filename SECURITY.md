# Security policy

## Supported versions

| Version | Supported |
|---|---|
| Latest 0.x release | Yes |
| Older releases | No |

## Reporting a vulnerability

Please report it privately, not in a public issue.

1. Open the [Security tab](https://github.com/ShazMoghaddam/bezel-diagram/security) and press **Report a vulnerability**, or go straight to [a new advisory](https://github.com/ShazMoghaddam/bezel-diagram/security/advisories/new).
2. Describe the problem, the version you used and the steps to see it. Leave out any real API keys.

You'll get a reply within 7 days. Once the problem is confirmed, I'll agree a fix and a disclosure date with you, and credit you unless you'd rather stay anonymous.

## Keeping your API key safe

Only the AI draft needs a key. Drawing, checking and the pull request action don't.

- **For drafts on GitHub, keep it in a secret** called `ANTHROPIC_API_KEY`. Never put it in a file, an issue or a screenshot.
- **For `init` on your computer, paste it when asked.** It stays hidden, goes only to Anthropic and is never saved.
- **Set a monthly spending limit** on your Anthropic account, so a mistake can't get expensive.
- **If it leaks, delete it** in your [Anthropic account](https://platform.claude.com/settings/keys) straight away, then make a new one.

## What the tool does to stay safe

- **It reads your code but never runs it.** That includes code in pull requests.
- **The action can only commit** the two pictures and the README. It never commits to your main branch.
- **Drafts only start by hand.** On GitHub they go on a new branch for you to check. `init` asks before it sends anything, and never commits.
- **Files that look like they hold secrets are left out** of what's sent to Anthropic. This can't catch everything.
- **Links that point outside the repo are never followed.**

## Scope

In scope:

- Text from a YAML file or an AI draft that ends up as unsafe markup in a picture, README or comment.
- Any way for a pull request to run code, reach a token or key, or commit something it shouldn't.
- Files that clearly hold secrets being sent to Anthropic.

Out of scope:

- An AI draft that's wrong or misses something. Please open a normal issue for that.
- Problems in GitHub, Anthropic or other services. Please report those to them.
