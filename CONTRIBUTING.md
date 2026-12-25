# Contributing to Bezel Diagram

Thanks for helping. Bug reports, ideas and pull requests are all welcome. For anything big, please open an issue first so we can agree on it.

## Setup

You need [Node.js](https://nodejs.org/) 22 or newer.

```bash
npm install
npm run check     # types and tests
npm run example   # redraws the picture in the README
npm run build     # builds the command in dist/
```

You don't need an API key. The tests use a pretend AI, so they're free and work offline.

## Where things are

| Folder | What's in it |
|---|---|
| `src/` | The tool. [How it works](README.md#how-it-works) says what each file does |
| `action.yml`, `action/` | The action that redraws and warns on pull requests |
| `draft/` | The action that writes a first draft with AI |
| `examples/` | A real repo's diagram, checked by a person |
| `scripts/` | Fonts, the banner, the model comparison and the "Try a repo" workflow |
| `test/` | The tests |

## Making a change

1. Work on a new branch.
2. Add a test for anything that changes what the tool does.
3. If pictures change, run `npm run example`, look at the result and commit it. A test fails if you forget.
4. Add a line to `CHANGELOG.md` under **Unreleased**.
5. Run `npm run check`, then open a pull request that says what changed and why.

## Guidelines

- **Easy to read comes first,** in diagrams, messages and code.
- **The same file always gives the same picture.** Nothing random, and no dates or times.
- **Errors say what's wrong and how to fix it,** in plain English.
- **Treat text from a YAML file or the AI as unsafe.** Use `safe()` in pictures and `plain()` in Markdown.
- **Each shape keeps its meaning.** Colour only says which group something is in.
- **Text needs a contrast of at least 4.5,** in light and dark.

## Testing drafts

Changes to what the AI reads (`src/gather.ts`) or how it's asked (`src/prompt.ts`) need a try on real repos. The maintainer can run two workflows by hand. Both use the repo's API key and cost money:

- **Try a repo** drafts any public repo.
- **Compare models** drafts the example repo with three models and compares each one with the checked version.

Then read every arrow against the code. The computer can only tell that a quote is real, not that the arrow is right.

## Releasing

1. Change the version in `package.json` and `package-lock.json`, and the version after each `@` in the README's workflows.
2. Move the **Unreleased** notes in `CHANGELOG.md` under the new version, with the date.
3. Merge the pull request once the checks pass.
4. Create a GitHub release from `main` with a new tag such as `v0.1.1`, using the changelog notes.

The **Release** workflow then publishes that version to npm. npm trusts the workflow directly ([trusted publishing](https://docs.npmjs.com/trusted-publishers)), so there's no token to keep.
