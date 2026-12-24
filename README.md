# Bezel Diagram

[![Checks](https://github.com/ShazMoghaddam/bezel-diagram/actions/workflows/checks.yml/badge.svg)](https://github.com/ShazMoghaddam/bezel-diagram/actions/workflows/checks.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

**Turn a repo into one clear diagram of how it fits together, with proof from the code behind every arrow.**

You describe the repo in a small YAML file, or let AI write the first draft for you to check. Bezel Diagram checks it, draws the picture in light and dark, and can keep your README up to date with both the picture and the proof.

> **Early days.** The first release, v0.1, is on its way.

<!-- bezel-diagram:start -->
<!-- Written by Bezel Diagram. Change bezel-diagram.yml instead of this part, or your edits will be lost. -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="examples/europe-energy-economy/diagram-dark.svg">
  <img src="examples/europe-energy-economy/diagram-light.svg" alt="Diagram of how Energy &#38; the Economy fits together. 12 parts of the repo in 5 groups: Data pipeline, Monthly challenge, Findings report, Community and Checks. Outside the repo: Energy data publishers and Readers and challengers. The main path goes from Energy data publishers to Data refresh, then Energy datasets, then Report builder, then Energy findings.">
</picture>

<details>
<summary><strong>About this diagram</strong></summary>

A free data challenge about Europe&#39;s energy: what it costs, where it comes from and who pays.

**Repo:** [Energy &#38; the Economy](<https://github.com/ShazMoghaddam/europe-energy-economy>)<br>
**Built with:** Python, Bezel Charts, GitHub Actions<br>
**Made by:** Shaz Moghaddam<br>
**Last checked by a person:** 23 December 2026

**In words**

12 parts of the repo in 5 groups: Data pipeline, Monthly challenge, Findings report, Community and Checks. Outside the repo: Energy data publishers and Readers and challengers. The main path goes from Energy data publishers to Data refresh, then Energy datasets, then Report builder, then Energy findings.

- **Data pipeline:** Weekly refresh (automation), Data refresh (code that runs), Energy datasets (stored data)
- **Monthly challenge:** Challenge starter (code that runs), Brief charts (code that runs), Monthly brief (something to read)
- **Findings report:** Report builder (code that runs), Main README (something to read), Report charts (something to read), Energy findings (something to read)
- **Community:** Community submissions (something to read)
- **Checks:** Tests (pass or fail check)

**Every arrow, with its proof** (the main path is in bold)

| From | What happens | To | Proof in the code |
|---|---|---|---|
| Energy data publishers | **provide data** | Data refresh | [<code>data/fetch.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/data/fetch.py)<br><code>EUROSTAT = &#34;https&#58;//ec.europa.eu/eurostat/api/</code> |
| Weekly refresh | runs weekly | Data refresh | [<code>.github/workflows/refresh.yml</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/.github/workflows/refresh.yml)<br><code>run: python data/fetch.py</code> |
| Data refresh | **writes data** | Energy datasets | [<code>data/fetch.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/data/fetch.py)<br><code>frame.to&#95;csv(HERE / filename, index=False)</code> |
| Energy datasets | gives prices | Challenge starter | [<code>challenges/2027-01-two-shocks/starter.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/challenges/2027-01-two-shocks/starter.py)<br><code>pd.read&#95;csv(ROOT / &#34;data&#34; / &#34;world&#95;prices.csv&#34;)</code> |
| Energy datasets | gives prices | Brief charts | [<code>challenges/2027-01-two-shocks/make&#95;charts.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/challenges/2027-01-two-shocks/make_charts.py)<br><code>pd.read&#95;csv(ROOT / &#34;data&#34; / &#34;world&#95;prices.csv&#34;)</code> |
| Brief charts | draws with Bezel Charts | Monthly brief | [<code>challenges/2027-01-two-shocks/make&#95;charts.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/challenges/2027-01-two-shocks/make_charts.py)<br><code>save(HERE / &#34;two-shocks.svg&#34;)</code> |
| Energy datasets | **feeds report** | Report builder | [<code>findings/build.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/findings/build.py)<br><code>pd.read&#95;csv(DATA / name, &#42;&#42;kw)</code> |
| Report builder | updates findings | Main README | [<code>findings/build.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/findings/build.py)<br><code>README.write&#95;text(text, encoding=&#34;utf-8&#34;)</code> |
| Report builder | draws with Bezel Charts | Report charts | [<code>findings/build.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/findings/build.py)<br><code>Charts go into charts/ as SVG files, made with bezel-charts</code> |
| Report builder | **writes report** | Energy findings | [<code>findings/build.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/findings/build.py)<br><code>REPORT.write&#95;text(report, encoding=&#34;utf-8&#34;)</code> |
| Energy findings | checked by | Tests | [<code>tests/test&#95;findings.py</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/tests/test_findings.py)<br><code>return (ROOT / &#34;findings&#34; / &#34;README.md&#34;).read&#95;text(encoding=&#34;utf-8&#34;)</code> |
| Readers and challengers | run it | Challenge starter | [<code>challenges/2027-01-two-shocks/README.md</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/challenges/2027-01-two-shocks/README.md)<br><code>python3 challenges/2027-01-two-shocks/starter.py</code> |
| Readers and challengers | share work | Community submissions | [<code>CONTRIBUTING.md</code>](https://github.com/ShazMoghaddam/europe-energy-economy/blob/HEAD/CONTRIBUTING.md)<br><code>submissions/YYYY-MM/your-github-username/</code> |

</details>
<!-- bezel-diagram:end -->

This is [europe-energy-economy](https://github.com/ShazMoghaddam/europe-energy-economy), drawn from [this YAML file](examples/europe-energy-economy/bezel-diagram.yml). The bolder line is the main path through the repo. Open **About this diagram** for the same thing in words, with a link to the code behind every arrow.

## Try it

You need [Node.js](https://nodejs.org/) 22 or newer.

```bash
git clone https://github.com/ShazMoghaddam/bezel-diagram.git
cd bezel-diagram
npm install
npm run example
```

That redraws the picture above and updates this README. To draw your own repo, write a `bezel-diagram.yml` and run:

```bash
npm run build
node dist/cli.js draw path/to/bezel-diagram.yml --out path/to/save
node dist/cli.js check path/to/bezel-diagram.yml --repo path/to/your-repo
```

- `draw` makes `diagram-light.svg` and `diagram-dark.svg`.
- `draw --readme path/to/README.md` also puts the picture and the "About this diagram" section in your README.
- `check` confirms every quote is really in the code. Add `--since main` to list new scripts and workflows that aren't in the diagram too. It can't tell whether an arrow describes the code correctly, so a person still needs to check that.

### Put it in your README

Add these two lines where the diagram should go:

```html
<!-- bezel-diagram:start -->
<!-- bezel-diagram:end -->
```

Then run `draw` with `--readme`. Only the part between the two lines changes, and it's rewritten each time, so make your edits in the YAML file instead.

## Let AI write the first draft

Add this file to your repo as `.github/workflows/draft-diagram.yml`, and an [Anthropic API key](https://platform.claude.com/settings/keys) called `ANTHROPIC_API_KEY` under **Settings > Secrets and variables > Actions**:

```yaml
name: Draft diagram

on:
  workflow_dispatch: # only when you press the button

permissions:
  contents: write # to push the new branch

jobs:
  draft:
    runs-on: ubuntu-latest
    steps:
      - uses: ShazMoghaddam/bezel-diagram/draft@main # use a release once there is one
        with:
          api-key: ${{ secrets.ANTHROPIC_API_KEY }}
```

Then go to **Actions > Draft diagram > Run workflow**. The draft and its pictures go on a new branch, with a link to open the pull request.

- **You still need to check it.** Every quote is confirmed to be in the code, and arrows without one are left out. That doesn't prove an arrow is true, and the AI can miss things.
- **Drafting sends code to Anthropic.** It sends your README, workflows, main code files and the names of your other files. To see exactly which ones, without sending anything, run `node dist/cli.js draft --repo path/to/your-repo --list`. Think about this before drafting a private repo.
- **Files that look like they hold secrets are never sent.** That covers names like `.env` and common kinds of key inside files. It can't catch everything, so don't keep secrets in your repo.
- **It reads the most useful files first.** That's your README, workflows, whatever starts things and the files that many others use. In folders full of similar files, it may only read a couple.
- **It costs a little.** Anthropic charges your API key for each draft. In our test on [one repo](examples/europe-energy-economy), a draft cost about 1 cent with the default model, 26 cents with Sonnet 5.6 and 40 cents with Opus 5.6. A draft reads up to about 90,000 tokens, plus one more go if something needs fixing. Set a monthly spending limit on your Anthropic account too.
- **It never overwrites a diagram you already have.** Redraws and warnings don't use AI.

| Setting | Default | What it's for |
|---|---|---|
| `api-key` | | Your Anthropic API key. Always use a secret |
| `model` | `claude-haiku-5-5` | The Anthropic model. `claude-sonnet-5-6` and `claude-opus-5-6` tend to add more detail, but cost more |
| `branch` | `draft-diagram` | The new branch |
| `file` | `bezel-diagram.yml` | Where to save the YAML file |
| `pictures` | `docs` | The folder for the pictures |

## Keep it up to date with the GitHub Action

Add this file to your repo as `.github/workflows/diagram.yml`:

```yaml
name: Diagram

on:
  pull_request:

permissions:
  contents: write # to commit the redrawn picture
  pull-requests: write # to leave the comment

jobs:
  diagram:
    runs-on: ubuntu-latest
    steps:
      - uses: ShazMoghaddam/bezel-diagram@main # use a release once there is one
```

It does two things on each pull request:

- **Redraws.** If you've changed the YAML, it draws the new pictures, updates your README and commits them to the same pull request. It never commits to your main branch.
- **Warns.** It checks every quote and looks for new scripts and workflows that aren't in the diagram. If something needs a look, it leaves one comment and keeps that comment up to date. It never stops you merging.

| Setting | Default | What it's for |
|---|---|---|
| `file` | `bezel-diagram.yml` | The YAML file |
| `pictures` | `docs` | The folder for the pictures |
| `readme` | `README.md` | The README to update. Use `""` to only draw the pictures |
| `checks` | none | A workflow to run again after a redraw, such as `checks.yml` |

- **Use `checks` if your pull requests need a green tick.** GitHub doesn't run other workflows on a commit made by an action. This starts yours, but it needs `workflow_dispatch:` in that workflow and `actions: write` in this one.
- **Pull requests from forks** can't be changed or commented on, so the result is in the run's summary instead.
- **It only reads your code.** It never runs anything from the pull request, uses no AI and sends your code nowhere.

## The YAML file

```yaml
repo:
  name: My project
  link: https://github.com/me/my-project
  # These four are optional, and appear on the card.
  about: What the project does, in a sentence.
  built-with: TypeScript, Node.js
  made-by: Me
  last-checked: 2026-12-23 # the day a person last checked the diagram against the code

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

- **You set the last-checked date.** The tool never changes it, so an old date is a fair warning that the diagram may be out of date.
- **The card finds its own space.** It goes in a free corner. If there isn't one, the picture grows, so the card never covers anything.
- **GitHub shows diagrams as pictures.** Nothing inside them can be clicked, which is why the links are in the section underneath.
- **Keep names short.** Box names can have up to 32 characters and arrow labels up to 24.
- **Fewer boxes read better.** Leave out anything a newcomer doesn't need.
- **Wide diagrams get stacked.** Above about 1,000 pixels, vertical diagrams put groups under each other, so text stays readable in a README. A few very wide groups can still go over.
- **Quotes ignore spacing.** Reformatting your code won't break them.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagram-dark.svg">
  <img src="docs/diagram-light.svg" alt="Diagram of how Bezel Diagram fits together. Your pull request starts the action, which runs the tool, which saves the light and dark pictures. The action then commits and comments on the pull request.">
</picture>

Bezel Diagram draws this one of itself, from [`bezel-diagram.yml`](bezel-diagram.yml), and its own action keeps it up to date.

The code runs in four steps, one file each:

1. [`read.ts`](src/read.ts) reads the YAML and explains any mistakes.
2. [`proof.ts`](src/proof.ts) looks for each quote in the code, when you run `check`.
3. [`layout.ts`](src/layout.ts) decides where everything goes.
4. [`draw.ts`](src/draw.ts) turns that into an SVG, with the card from [`card.ts`](src/card.ts).

[`readme.ts`](src/readme.ts) then writes the README section, if you ask for it. For a first draft, [`gather.ts`](src/gather.ts) chooses the files, with [`uses.ts`](src/uses.ts) counting which ones the others rely on, [`prompt.ts`](src/prompt.ts) holds what we ask the AI, and [`draft.ts`](src/draft.ts) checks its answer. On a pull request, [`review.ts`](src/review.ts) decides what to warn about, and [`publish.sh`](action/publish.sh) commits and comments.

The same file always gives the same picture. Drawing and checking happen on your own computer or in your own workflow, and only drafting sends anything out.

## Credits

- Inspired by GitDiagram, with its own improved code, look and features.
- Layout by [elkjs](https://github.com/kieler/elkjs), the JavaScript version of the Eclipse Layout Kernel: EPL-2.0.
- [Figtree](https://github.com/erikdkennedy/figtree) and [IBM Plex Mono](https://github.com/IBM/plex), built into each picture: SIL Open Font License. The licences are in [`fonts/`](fonts).

## Licence

[MIT](LICENSE)

---

Created by **Shaz Moghaddam** · London
[Website](https://shazmoghaddam.github.io/) · [LinkedIn](https://www.linkedin.com/in/shazmoghaddam/)
