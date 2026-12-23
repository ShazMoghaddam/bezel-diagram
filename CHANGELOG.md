# Changelog

All notable changes to Bezel Diagram are listed here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- `bezel-diagram draw` reads a YAML file and draws the diagram as an SVG, in light and dark.
- Six shapes, each with a fixed meaning: outside the repo, code, automation, checks, data and pages.
- Every arrow needs a label and proof: a file and a short quote from the code. `bezel-diagram check` confirms each quote is really there.
- Mistakes in the YAML are explained in plain English, with line numbers.
- Vertical diagrams stack their groups to stay about as wide as a README. `direction: horizontal` is there for wide pages and slides.
- `main: true` makes the most important route through the repo bolder.
- A first example, [europe-energy-economy](examples/europe-energy-economy), checked against the real code.
