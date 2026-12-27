# Changelog

All notable changes to Bezel Diagram are listed here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- A 47-second film in the README shows what Bezel Diagram does and how to run it, with a voiceover and captions.

## [0.2.0] - 2026-12-27

### Added

- `npx bezel-diagram init` sets up a repo with a few questions. It writes a first draft, draws the pictures, puts the diagram where you choose in your README and offers to add the workflow that keeps it up to date.
- `init` shows which files would be sent and the most a draft could cost before anything is sent. A key you paste in is hidden, used once and never saved.
- `init` works without AI too. It writes a small YAML file to fill in, then finishes the setup when you run it again.

### Changed

- The quick start in the README now begins with `init`. Setting up on GitHub, with nothing to install, still works the same.

## [0.1.1] - 2026-12-25

### Added

- Bezel Diagram is on npm, so `npx bezel-diagram` runs it with nothing to install. Each GitHub release publishes the new version.
- `--version` shows which version you're using.

### Fixed

- One slip in the YAML now shows one problem. A single wrong space or missing quote could print an error for every line after it.
- Common YAML slips are explained in plain English, with how to fix them.

## [0.1.0] - 2026-12-24

The first release.

### Added

- `bezel-diagram draw` reads a YAML file and draws the diagram as an SVG, in light and dark.
- Six shapes, each with a fixed meaning: outside the repo, code, automation, checks, data and pages.
- Every arrow needs a label and proof: a file and a short quote from the code. `bezel-diagram check` confirms each quote is really there.
- Mistakes in the YAML are explained in plain English, with line numbers.
- Vertical diagrams stack their groups to stay about as wide as a README. `direction: horizontal` is there for wide pages and slides.
- `main: true` makes the most important route through the repo bolder.
- A card in a free corner shows what the repo is, where it lives, when a person last checked the diagram and what each shape means.
- `draw --readme` puts the picture in a README, with an "About this diagram" section: the diagram in words, and every arrow with a link to its proof.
- Pictures have alt text and a description for screen readers, written from the YAML.
- A GitHub Action redraws the diagram in the same pull request as the YAML change, and leaves one comment when the diagram may be out of date. It's only ever a warning, and it never warns about Bezel Diagram's own workflows.
- AI can write the first draft, from a button in GitHub Actions or `bezel-diagram draft`. Arrows without real proof are fixed once or left out, files that might hold secrets are never sent, and a person still has to check the result. It uses Claude Haiku 5.5 unless you choose another model.
- Drafts read the files that others rely on first, and only a couple from folders full of similar ones.
- `check --since` lists new scripts and workflows that aren't in the diagram. `review` does everything the action needs in one go.
- Arrows can loop back, and the main path always flows forwards.
- A first example, [europe-energy-economy](examples/europe-energy-economy), checked against the real code.

[Unreleased]: https://github.com/ShazMoghaddam/bezel-diagram/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/ShazMoghaddam/bezel-diagram/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/ShazMoghaddam/bezel-diagram/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/ShazMoghaddam/bezel-diagram/releases/tag/v0.1.0
