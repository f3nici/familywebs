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
| D7 | The Fenici Material look and the Auto / Light / Dark setting, 15 Dec 2026 | STANDARDS.md sections 2 and 3. Geist replaces Inter and is bundled. The choice is kept in localStorage (`familyTreeTheme`) and applied by `public/theme.js` before CSS paints; Auto leaves `data-theme` off so the CSS follows `prefers-color-scheme`. Teal `#0f6e6e`, `#4fc4c0` in dark. Restyle only: D3 holds. |
| D8 | Edge cases (STANDARDS.md section 10), 28 Dec 2026 | No server, so the checks live where the tree is changed: `src/lib/validate.js` trims names, refuses empty ones and caps lengths (names 200, notes 50,000, tree name 100), and the forms use the same limits. Families reuse names, so a same name and birth date asks first instead of being refused; the same two partners twice is refused, as they would share one joining point. Section 4 (sign in) and the account, password and email items don't apply. |
| D9 | Two tabs: compare before saving, 28 Dec 2026 | Each tab remembers the saved text it last wrote or read. Before writing it reads storage again; if that differs, another tab saved since, so nothing is written and a banner offers the latest copy. A `storage` event loads the other tab's copy straight away. An open edit keeps the person it started from and is compared, whole, with the saved person before saving (a person has no separate version number in the FamilyBushes format); a relationship edit is compared the same way with the family it started from. |
| D10 | Time zone fixed at build time, 28 Dec 2026 | Dates of birth and death are calendar dates and never go through a time zone. "Today" for ages is the date in `VITE_TZ` (Docker build arg `APP_TZ`), default Australia/Perth, because a static build has no runtime config. |
