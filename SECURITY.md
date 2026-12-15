# Security

Family Webs holds family history, which can include living people's names,
dates and relationships, so reports of a weakness are welcome.

## Reporting a vulnerability

Please report it privately, not in a public issue: on GitHub, open
**Security**, then **Report a vulnerability**
(<https://github.com/f3nici/familywebs/security/advisories/new>). Include the
version (the image tag, or `package.json`), what you did and what happened.

A fix goes out as a new release, and the advisory is published once it is
out.

## Supported versions

Only the newest release (`latest` on `ghcr.io/f3nici/familywebs`) gets
fixes. `beta` is the newest change merged to `main` and is not a release.

## How it is protected

- There is no server-side code and no account: a tree stays in the visitor's
  browser until they export it.
- The image runs nginx as a non-root user on a read-only filesystem, answers
  only GET and HEAD, never serves hidden files, and sends a strict Content
  Security Policy (no script or font from another origin).
- A shared `family.json` is readable by anyone who can reach the server. Put
  it behind your reverse proxy's authentication if the tree is private.

## Scope

A weakness that needs the container's port opened beyond a reverse proxy, or
a tree shared without the proxy's authentication, is out of scope.
