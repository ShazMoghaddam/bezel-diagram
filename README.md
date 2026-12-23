# Bezel Diagram

[![Checks](https://github.com/ShazMoghaddam/bezel-diagram/actions/workflows/checks.yml/badge.svg)](https://github.com/ShazMoghaddam/bezel-diagram/actions/workflows/checks.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

**Turn a repo into one clear diagram of how it fits together, with proof from the code behind every arrow.**

You describe the repo in a small YAML file. Bezel Diagram checks it and draws the picture, in light and dark.

> **Early days.** This is the first building block and isn't on npm yet. A GitHub Action and AI-written first drafts are planned for v0.1.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="examples/europe-energy-economy/diagram-dark.svg">
  <img src="examples/europe-energy-economy/diagram-light.svg" alt="Diagram of the europe-energy-economy repo. Energy data publishers feed a weekly data refresh, which writes the datasets. The datasets feed the findings report and the monthly challenge.">
</picture>

This is [europe-energy-economy](https://github.com/ShazMoghaddam/europe-energy-economy), drawn from [this YAML file](examples/europe-energy-economy/bezel-diagram.yml). The bolder line is the main path through the repo.

## Try it

You need [Node.js](https://nodejs.org/) 22 or newer.

```bash
git clone https://github.com/ShazMoghaddam/bezel-diagram.git
cd bezel-diagram
npm install
npm run example
```

That redraws the picture above. To draw your own repo, write a `bezel-diagram.yml` and run:

```bash
npm run build
node dist/cli.js draw path/to/bezel-diagram.yml --out path/to/save
node dist/cli.js check path/to/bezel-diagram.yml --repo path/to/your-repo
```

- `draw` makes `diagram-light.svg` and `diagram-dark.svg`.
- `check` confirms every quote is really in the code. It can't tell whether an arrow describes the code correctly, so a person still needs to check that.

## The YAML file

```yaml
repo:
  name: My project
  link: https://github.com/me/my-project

direction: vertical        # or horizontal. Vertical is the default and fits a README.

groups:                    # up to six, coloured in this order
  app: The app

boxes:
  visitor:
    name: Visitor
    kind: outside          # outside boxes have no group
  server:
    name: Web server
    kind: code
    group: app
    path: src/server.ts

arrows:
  - from: visitor
    to: server
    label: opens a page
    main: true             # part of the bolder main path
    proof:
      file: src/server.ts
      text: app.get("/"
```

You never set sizes, positions or colours. If something's wrong, the tool tells you what and on which line.

### What each kind means

| `kind` | Shape | Use it for |
|---|---|---|
| `outside` | Circle | Anything outside the repo: people, services, data sources |
| `code` | Rectangle | Code that runs: scripts, apps, modules |
| `automation` | Hexagon | Anything that runs by itself, such as a scheduled workflow |
| `check` | Diamond | Something that passes or fails, such as tests |
| `data` | Cylinder | Stored data: files, folders, databases |
| `page` | Page with a folded corner | Something people read or look at: reports, charts, web pages |

Shape says what a thing is. Colour only says which group it's in.

### Good to know

- **Keep names short.** Box names can have up to 32 characters and arrow labels up to 24.
- **Fewer boxes read better.** Leave out anything a newcomer doesn't need.
- **Wide diagrams get stacked.** Above about 1,000 pixels, vertical diagrams put groups under each other, so text stays readable in a README. A few very wide groups can still go over.
- **Quotes ignore spacing.** Reformatting your code won't break them.

## How it works

The code runs in four steps, one file each:

1. [`read.ts`](src/read.ts) reads the YAML and explains any mistakes.
2. [`proof.ts`](src/proof.ts) looks for each quote in the code, when you run `check`.
3. [`layout.ts`](src/layout.ts) decides where everything goes.
4. [`draw.ts`](src/draw.ts) turns that into an SVG.

The same file always gives the same picture. Nothing is sent anywhere.

## Credits

- Heavily inspired by [GitDiagram](https://github.com/ahmedkhaleel2004/gitdiagram) by Ahmed Khaleel. Bezel Diagram has its own code and its own look.
- Layout by [elkjs](https://github.com/kieler/elkjs), the JavaScript version of the Eclipse Layout Kernel: EPL-2.0.
- [Figtree](https://github.com/erikdkennedy/figtree) and [IBM Plex Mono](https://github.com/IBM/plex), built into each picture: SIL Open Font License. The licences are in [`fonts/`](fonts).

## Licence

[MIT](LICENSE)

---

Created by **Shaz Moghaddam** · London
[Website](https://shazmoghaddam.github.io/) · [LinkedIn](https://www.linkedin.com/in/shazmoghaddam/)
