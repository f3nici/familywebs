# Family Webs: instructions for Claude Code

A family tree viewer and editor that runs entirely in the browser and reads
and writes FamilyBushes files. No backend, no accounts: a tree lives in the
visitor's localStorage and is exported to a file to keep. Served as static
files by nginx in `ghcr.io/f3nici/familywebs`, and published to GitHub Pages.
A mounted `family.json` turns the container into a read-only viewer.

Build conventions (CI, image, look, licence, writing) follow
[STANDARDS.md](STANDARDS.md). Decisions specific to this app are in
[docs/10-decisions.md](docs/10-decisions.md); where it and STANDARDS.md
disagree on an area the standard covers, the standard wins.

## Stack

React 19 + Vite (stays React, by decision), React Flow for the web view,
dagre and d3-force for layout, plain CSS with custom-property tokens
(`src/styles.css`, the Fenici Material look with Geist bundled in
`src/assets/fonts`), the Auto / Light / Dark setting in `src/lib/theme.js`
and `public/theme.js`, Vitest + Testing Library, ESLint flat config + Prettier.
nginx-unprivileged in the image.

## Hard rules

- **Do not change the tree layout or the code that draws the lines between
  people** (`src/components/FluidTree.jsx`, `GenerationalView.jsx`,
  `GenerationalMinimap.jsx`, `src/lib/tree.js`). A restyle changes colours,
  fonts, panels and controls only. `tests/unit/lines.test.jsx` must keep
  passing unchanged. These files are left out of Prettier on purpose.
- Nothing loads from another site: no CDN, no Google Fonts, no analytics. The
  nginx Content Security Policy enforces it and the smoke test checks it.
- Saved data that can't be read is left untouched, never overwritten.
- Read-only mode (a mounted `family.json`) never offers editing, import or
  export, and never writes to localStorage.
- Keep `deploy.yml` (GitHub Pages) working: the build uses relative paths
  (`base: './'`).
- Australian English in the UI, no em dashes, short factual comments.

## Test

```bash
npm ci
npm run format:check
npm run lint
npm test
npm run build
docker build -t familywebs:ci . && tests/smoke.sh familywebs:ci
```

CI runs all of it (`.github/workflows/ci.yml`). A release is a merged bump of
`package.json`'s version with a CHANGELOG section; see README.
