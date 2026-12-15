# 10. Decisions

## 1. Locked

| # | Decision | Notes |
| --- | --- | --- |
| D1 | Runs entirely in the browser; no backend, no accounts | A tree is kept in localStorage and exported to a file. A mounted `family.json` is the only server-side data, and it is read-only. |
| D2 | React + Vite | Kept React when the other apps moved to Vue (STANDARDS.md section 1). |
| D3 | Tree layout and line drawing are not changed by restyles | `FluidTree.jsx`, `GenerationalView.jsx`, `GenerationalMinimap.jsx` and `src/lib/tree.js`, guarded by `tests/unit/lines.test.jsx`. Left out of Prettier so formatting never touches them. |
| D4 | FamilyBushes FBFT is the file format | Unknown fields pass through untouched. |
| D5 | Nothing loads from another site | Fonts and scripts are bundled; the CSP forbids other origins. |
| D6 | Adopts the Fenici build standard ([STANDARDS.md](../STANDARDS.md)), 15 Dec 2026 | CI is `checks.yml`, `ci.yml`, `release.yml` and `auto-release.yml` (replacing `docker-image.yml`); `deploy.yml` (GitHub Pages) stays. Images on `ghcr.io/f3nici/familywebs` only (no Docker Hub copy has ever existed). Prettier added. Licence changes to PolyForm Noncommercial 1.0.0. Where an earlier decision here disagrees with the standard, the standard wins. |
