# Changelog

All notable changes to Family Webs are listed here. Versions follow
[Semantic Versioning](https://semver.org).

## [Unreleased]

### Fixed
- Two tabs open on the same tree no longer undo each other: a change saved in one tab shows in the other, an edit open on a person changed elsewhere is kept but not saved over the change (with a Reload button), and a tab that missed a change shows a banner instead of writing its older copy.
- When the browser refuses to save (storage full or turned off), a banner says so and offers Try again, instead of losing the change silently.
- Names are trimmed, and a first name (and surname, when adding) of only spaces is refused with a plain message, in the add form and the details.
- Names have a 200 character limit, notes 50,000 and tree names 100, with a plain message when over.
- Adding someone with the same name and birth date as a person already in the tree asks first. The same two partners can't be added as a second relationship, which drew them twice.
- Initials keep emoji, flags and accented letters whole, instead of showing half a character.
- Long names, notes and event notes wrap instead of widening the details, and a name too long for its tree card ends in "…" instead of being cut at both ends. Arabic and other right-to-left names show in the right order in fields, lists and the tree (`dir="auto"`).
- Ages count up to today in the app's time zone, Australia/Perth unless built with another (`APP_TZ`), not whatever zone the browser is in.
- A slow start shows "Opening the family tree…" instead of a blank page.

### Changed
- STANDARDS.md updated with section 10, Edge cases.
- The Screenshots workflow also checks the layout with Arabic, emoji and very long names at 320px wide, a phone on its side and 200% zoom, and fails on sideways scrolling or anything cut off.
- README: screenshots of a made-up tree, light and dark, desktop and phone.
- The Fenici Material look (STANDARDS.md section 2): Geist type, a tonal blue-grey ground with the people list, tree and details as rounded cards, pill buttons and tonal chips, all keeping the teal accent. Tree layout and line drawing are unchanged.
- The theme button is now an Auto / Light / Dark setting in the header (and on the welcome screen). Auto, the default, follows the device, and the saved choice is applied before the page paints. A light or dark choice saved earlier is kept.
- Builds follow the Fenici build standard (STANDARDS.md): CI is split into checks, CI and Release workflows, and Prettier checks formatting. Images and tags are the same as before.
- Licensed under the PolyForm Noncommercial License 1.0.0 (COMMERCIAL-LICENCE.md explains commercial use).

### Added
- `docker-compose.build.yml` to build the image from source, and `.env.example` for the image tag and host port.
- CLAUDE.md, SECURITY.md and docs/10-decisions.md.

## [1.0.0] - 2026-12-15

First versioned release, and a rebuild of the app on a modern toolchain.

### Added
- Opens and saves FamilyBushes `.fbft` files, and keeps every FamilyBushes field (events, attributes, credits, photos and more) when saving JSON. Fixes #70.
- Container image `ghcr.io/f3nici/familywebs` (amd64 and arm64): nginx as non-root, read-only filesystem, strict Content Security Policy. `:latest` follows releases and `:beta` follows `main`.
- Read-only sharing built in: mount a `family.json` into the container and the app opens it for viewing only. Replaces the separate `viewonly` branch.
- Families with one known parent can be added, edited and drawn in both views.
- All of a person's dated events, event notes and attributes show in their details.
- Export menu: Family Webs JSON or FamilyBushes `.fbft`.
- Unit and app tests, lint, image smoke test, vulnerability scan and Dependabot.

### Changed
- New look: Inter type, a calmer light and dark palette, a cleaner header and sidebar, solid connection lines, and phone layouts with a people drawer, an actions menu and a details sheet. Tree layout and line drawing are unchanged.
- Updated to React 19.
- Built with Vite from npm packages. No scripts, styles or fonts load from other sites, and the browser no longer compiles the app on every visit.
- Dragged positions in both views are saved in the browser as you work, so switching views or reloading no longer loses them.
- Deleting a person keeps the other parent linked to their children.
- Relationship names use the other person's gender ("Aunt", not "Uncle"), and "Great-" and cousin labels are consistent.
- Import checks the file and explains what's wrong instead of loading broken data. Saved data that can't be read is left untouched.
- Keyboard access and screen reader labels across the app.

### Fixed
- Birth and death dates no longer show a day early in timezones west of UTC.
- Export no longer drops `surnameAssumed`, photos, attachments, events or credits.
- New people no longer get an invalid id when the tree has non-numeric ids.
- People added in Web View now appear without regenerating the layout.
- Ages are correct around birthdays, and blank when a death has no date.
- Help no longer says there's no autosave.
