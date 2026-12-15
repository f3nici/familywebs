#!/usr/bin/env bash
# Smoke test for the Familywebs image. CI runs it on every pull request and
# before every publish; it runs the same way on any machine with Docker:
#
#     docker build -t familywebs:ci . && tests/smoke.sh familywebs:ci
#
# Containers run the way docker-compose.yml runs the app: read-only root
# filesystem, every capability dropped, no privilege escalation.
#
# No pipefail: the checks pipe curl into grep -q, which exits at the first
# match and leaves curl writing into a closed pipe.
set -eu

IMAGE="${1:-familywebs:ci}"
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"

HARDENED=(
  --read-only
  --cap-drop ALL
  --security-opt no-new-privileges:true
  --tmpfs /tmp:uid=101,gid=101,mode=0700
  --tmpfs /etc/nginx/conf.d:uid=101,gid=101,mode=0755
)

cleanup() {
  docker rm -f fw-editor fw-shared >/dev/null 2>&1 || true
  rm -f "$WORK/family.json"
  rmdir "$WORK" 2>/dev/null || true
}
trap cleanup EXIT
docker rm -f fw-editor fw-shared >/dev/null 2>&1 || true

wait_up() {
  for _ in $(seq 1 30); do
    curl -fsS -o /dev/null "http://127.0.0.1:$1/healthz" 2>/dev/null && return 0
    sleep 1
  done
  echo "nothing answering on port $1"; docker logs "$2" || true; exit 1
}
code() { curl -s --path-as-is -o /dev/null -w '%{http_code}' "$@"; }
fail() { echo "FAIL: $*"; exit 1; }

# ── Editor: no family.json ───────────────────────────────────────────────────
docker run -d --name fw-editor -p 18080:8080 "${HARDENED[@]}" "$IMAGE" >/dev/null
wait_up 18080 fw-editor
B=http://127.0.0.1:18080

test "$(code "$B/")" = 200 || fail "/ did not answer 200"
curl -fsS "$B/" | grep -q '<div id="root">' || fail "/ is not the app"
test "$(code "$B/family.json")" = 404 || fail "family.json must 404 when none is mounted"
test "$(code "$B/.git/config")" = 404 || fail "dotfiles must 404"
test "$(code -X POST "$B/")" = 405 || fail "POST must be refused"
test "$(code "$B/healthz")" = 200 || fail "healthz"

# Every script and stylesheet the page loads exists and comes from this origin.
assets=$(curl -fsS "$B/" | grep -oE '(src|href)="[^"]+"' | sed -E 's/^(src|href)="//; s/"$//')
test -n "$assets" || fail "no assets referenced"
for a in $assets; do
  case "$a" in http*|//*) fail "page loads from another origin: $a" ;; esac
  test "$(code "$B/${a#./}")" = 200 || fail "asset missing: $a"
done
js=$(printf '%s\n' "$assets" | grep -m1 'assets/.*\.js$')
curl -fsSI "$B/${js#./}" | tr -d '\r' | grep -qi 'cache-control: public, max-age=31536000, immutable' \
  || fail "hashed assets are not cached long-term"
# theme.js has no hash in its name, so it must not be cached long-term.
curl -fsSI "$B/theme.js" | tr -d '\r' | grep -qi 'cache-control: no-cache' || fail "theme.js may be cached"

headers=$(curl -fsSI "$B/" | tr -d '\r')
for h in "content-security-policy: default-src 'self'; script-src 'self'" \
         'x-content-type-options: nosniff' 'x-frame-options: DENY' \
         'referrer-policy: no-referrer' 'cache-control: no-cache'; do
  printf '%s\n' "$headers" | grep -qiF "$h" || fail "missing header on /: $h"
done
printf '%s\n' "$headers" | grep -qi '^server: nginx/' && fail "nginx version is exposed"

test "$(docker exec fw-editor id -u)" = 101 || fail "nginx is not running as uid 101"
if docker exec fw-editor sh -c 'echo x > /var/www/html/x' 2>/dev/null; then
  fail "the app's files are writable"
fi

# ── Shared, read-only: family.json mounted ───────────────────────────────────
cat > "$WORK/family.json" <<'JSON'
{"id":"smoke","name":"Smoke Family","people":{"1":{"name":"Ann","surname":"Smith"}},"mariages":[]}
JSON
chmod 0644 "$WORK/family.json"
docker run -d --name fw-shared -p 18081:8080 "${HARDENED[@]}" \
  -v "$WORK/family.json:/var/www/html/family.json:ro" "$IMAGE" >/dev/null
wait_up 18081 fw-shared
S=http://127.0.0.1:18081

curl -fsS "$S/family.json" | grep -q 'Smoke Family' || fail "mounted family.json not served"
fj=$(curl -fsSI "$S/family.json" | tr -d '\r')
printf '%s\n' "$fj" | grep -qi 'content-type: application/json' || fail "family.json is not served as JSON"
printf '%s\n' "$fj" | grep -qi 'cache-control: no-store' || fail "family.json may be cached"

echo "smoke test passed"
