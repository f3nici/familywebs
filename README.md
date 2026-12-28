<div align="center">
  <img src="docs/logo.png" alt="Family Webs Logo" width="200"/>

  # Family Webs

  **A browser-based visual family tree builder**

  [![GitHub Pages](https://img.shields.io/badge/demo-live-green.svg)](https://f3nici.github.io/familywebs)

</div>

---

**Family Webs** is a visual family tree builder inspired by [FamilyBushes](https://familybushes.com). It draws clean relationship maps and handles remarriages, step-families, half-siblings and single parents.

It runs entirely in the browser. There is no backend and no account: your tree is saved in your own browser, and you export it to a file to keep a copy.

## Features

* **Two views:** a free-form web you can drag around, and a generational tree laid out by generation
* **Complex families:** remarriages, step and half relations, and families with one known parent
* **Relationships to a home person:** pick anyone and every other person shows how they're related ("2nd Cousin 1x Removed", "Great-aunt")
* **FamilyBushes compatible:** opens and saves FamilyBushes `.fbft` files, and its JSON
* **Read-only sharing:** serve a tree with the container image and family can browse it without editing
* **Autosave in the browser**, including where you've dragged people. With the tree open in two tabs, a change saved in one shows in the other, and an older copy never overwrites it
* Names in any script or with emoji, including right-to-left names such as Arabic
* Auto, Light or Dark theme (Auto follows your device), keyboard accessible, works on phones

### Using the app

#### Starting a tree

Choose **Create New Tree**, then **Add Person** and **Add Relationship**. A relationship joins two partners, or one parent on their own, and lists their children. Click anyone to see and edit their details.

#### Moving trees between Family Webs and FamilyBushes

Family Webs uses FamilyBushes' tree format ([FBFT](https://familybushes.com/format/explain/fbft/)). A `.fbft` file is a zip holding `family_tree.json` plus any photos and attachments; Family Webs reads the tree and leaves the photos out. Its own `.json` export is that same `family_tree.json`, with a `viewState` section added for layout, so FamilyBushes data passes through Family Webs without losing fields.

When saving a `.fbft`, Family Webs writes what FamilyBushes requires: full dates, events in date order, a child listed under one family only, and `MALE`, `FEMALE` or `UNKNOWN` as gender.

#### Format in brief

```json
{
  "schema": "https://familybushes.com/format/explain/fbft?version=1.0.0",
  "id": "8d1f…",
  "name": "Smith Family",
  "credits": "",
  "events": [],
  "attributes": [],
  "people": {
    "1": { "name": "John", "surname": "Smith", "gender": "MALE",
           "events": [{ "type": "$_BIRTH", "dateStart": "1950-01-01" }] },
    "2": { "name": "Jane", "surname": "Smith", "surnameAssumed": "Doe", "gender": "FEMALE" },
    "3": { "name": "Alice", "surname": "Smith", "gender": "FEMALE" }
  },
  "mariages": [["1", "2", "3"]],
  "homePerson": "1"
}
```

`people` maps each id to a person. Each entry in `mariages` is `[partner, partner, child, child, …]`; either partner may be `null` for a single parent. Dates are `YYYY-MM-DD`, and a year on its own is written as `YYYY-01-01`.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/tree.png" alt="A made-up family tree in the web view, with the people list beside it"></td>
    <td width="50%"><img src="docs/screenshots/tree-dark.png" alt="The same tree in dark mode"></td>
  </tr>
  <tr>
    <td align="center"><sub>The web view</sub></td>
    <td align="center"><sub>The same, in dark</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/phone-welcome.png" alt="The welcome screen on a phone, with Auto, Light and Dark"></td>
    <td width="33%"><img src="docs/screenshots/phone-tree.png" alt="The tree on a phone"></td>
    <td width="33%"><img src="docs/screenshots/phone-tree-dark.png" alt="The tree on a phone in dark mode"></td>
  </tr>
  <tr>
    <td align="center"><sub>Start a tree or import one</sub></td>
    <td align="center"><sub>On a phone</sub></td>
    <td align="center"><sub>In dark</sub></td>
  </tr>
</table>

<sub>Everything in these screenshots is made up. CI takes a fresh set, light and dark, desktop and phone, on every pull request. Try the [live demo](https://f3nici.github.io/familywebs).</sub>

## Quick start (Docker Compose)

The image is published to `ghcr.io/f3nici/familywebs` for `amd64` and `arm64`. `:latest` is the newest release; `:beta` is the newest build of `main` that passed its checks.

```yaml
services:
  familywebs:
    image: ghcr.io/f3nici/familywebs:latest
    restart: unless-stopped
    read_only: true
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    tmpfs:
      - /tmp:uid=101,gid=101,mode=0700
      - /etc/nginx/conf.d:uid=101,gid=101,mode=0755
    ports:
      - "8090:8080"
    volumes:
      # Share one tree read-only. Leave this out for the full editor.
      - ./family.json:/var/www/html/family.json:ro
```

`docker compose up -d`, then open `http://localhost:8090`. The repository's [docker-compose.yml](docker-compose.yml) is the same file with comments, and [docker-compose.build.yml](docker-compose.build.yml) builds the image from source instead.

## Configuration

* **With `family.json` mounted**, everyone sees that tree read-only: no editing, import or export. To make the file, open the editor, build or import your tree, choose **Export > Family Webs (.json)** and save it next to the compose file as `family.json`. Replace the file and reload the page to update it; no restart needed.
* **Without it**, the app is the full editor, and each visitor's tree stays in their own browser.

Optional settings go in `.env` next to the compose file (see [.env.example](.env.example)): `TAG` picks the image (`latest`, a version such as `1.0.0`, or `beta`) and `FAMILYWEBS_HOST_PORT` the port on the host (default 8090).

Dates of birth and death are calendar dates and show exactly as entered, with no time zone shift. Ages count up to today's date in Perth (`Australia/Perth`); to use another zone, build the image yourself with `APP_TZ` set (for example `APP_TZ=Europe/London`), or set `VITE_TZ` for `npm run build`.

The container listens on port 8080 (set `PORT` to change it), runs nginx as a non-root user, and needs no writable filesystem beyond the two tmpfs mounts. It sends a strict Content Security Policy: the app loads nothing from other sites.

> The older `viewonly` branch and its `alpine/git` + `nginx` compose file still work, but the image above replaces them.

## Backups and recovery

There is no server-side data to back up. Your tree is saved in this browser as you work. It's lost if you clear browser data or switch browser or device, so use **Export** to keep a copy:

* **Family Webs (.json):** everything, including where you've placed people. Best for backups.
* **FamilyBushes (.fbft):** opens in FamilyBushes.

**Import** opens either kind of file.

To recover, choose **Import** and open the exported file. A shared `family.json` is just that export: keep a copy of it with your other backups.

## Development

Needs Node 20.19 or later.

```bash
npm ci
npm run dev       # local server with hot reload
npm test          # unit tests (Vitest)
npm run lint
npm run format    # Prettier; CI runs npm run format:check
npm run build     # production build in dist/
```

Conventions (CI, image, look, licence) follow [STANDARDS.md](STANDARDS.md); decisions specific to this app are in [docs/10-decisions.md](docs/10-decisions.md).

Build and smoke-test the image:

```bash
docker build -t familywebs:ci . && tests/smoke.sh familywebs:ci
```

### CI and releases

`ci.yml` runs the checks (`checks.yml`: audit, format, lint, tests, build), builds the image, smoke tests and scans it on every pull request and push to `main`. Every push to `main` that passes publishes `:beta` and `:beta-<short sha>`, and deploys GitHub Pages. To release a version, set it in `package.json`, add a `## [x.y.z]` section to `CHANGELOG.md`, and merge to `main`. Once that build is green, the Auto release workflow tags the commit `x.y.z`, publishes the GitHub release and starts the release build (`release.yml`). Publishing a release by hand (tag `x.y.z` or `vx.y.z` on `main`) still works, and Auto release then leaves it alone. The release build checks the tag matches `package.json`, publishes `:x.y.z`, `:x.y` and `:x`, moves `:latest`, and fills blank release notes from the changelog. A pre-release publishes its version only. To rebuild a release's image, run **Release** by hand with its version.

## Licence

Family Webs is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE). Noncommercial use is free; commercial use needs written permission ([COMMERCIAL-LICENCE.md](COMMERCIAL-LICENCE.md)). Copyright (c) 2026 Fenici.

Inspired by **FamilyBushes** and built for genealogy enthusiasts everywhere.
