#!/usr/bin/env bash
set -euo pipefail
umask 077

repo=/home/brand/apps/newrequestform
release_root=/home/brand/newrequestform-releases
app=newrequestform
env_file=${REQUEST_FORM_ENV_FILE:-"$repo/.env"}
uploads=${REQUEST_FORM_SHARED_UPLOADS_DIR:-"$repo/uploads"}

usage() {
  cat <<'EOF'
Usage on USIFHQTSAGRQT01 as brand:
  bash scripts/deploy-release.sh prepare <approved-commit>
  bash scripts/deploy-release.sh activate <release-path> --apply [--migration-applied --rollback-compatible]
  bash scripts/deploy-release.sh rollback <previous-path> --apply [--rollback-compatible]

Optional: REQUEST_FORM_ENV_FILE and REQUEST_FORM_SHARED_UPLOADS_DIR
must point to stable, absolute paths outside the release directory.
No database migration, NGINX changes, or PM2 save is performed.
EOF
}

die() { printf '%s\n' "$*" >&2; exit 1; }

require() {
  local cmd
  for cmd in "$@"; do
    command -v "$cmd" >/dev/null || die "Missing required command: $cmd"
  done
}

validate_env() {
  local file=$1
  [[ -f "$file" && -r "$file" ]] || die "Cannot read the production environment file: $file"
  env -u DATABASE_URL -u PRISMA_DB_PROVIDER -u IMPORT_UPLOADS_DIR node --env-file="$file" -e '
    const { DATABASE_URL, PRISMA_DB_PROVIDER, IMPORT_UPLOADS_DIR } = process.env;
    if (PRISMA_DB_PROVIDER !== "postgresql" || !/^postgres(?:ql)?:\/\//.test(DATABASE_URL ?? "")) {
      console.error("Expected a PostgreSQL DATABASE_URL and PRISMA_DB_PROVIDER=postgresql.");
      process.exit(1);
    }
    if (IMPORT_UPLOADS_DIR && !require("node:path").isAbsolute(IMPORT_UPLOADS_DIR)) {
      console.error("IMPORT_UPLOADS_DIR must be absolute for release deployments.");
      process.exit(1);
    }
  '
}

prepare() {
  local requested=$1 revision release
  require git node npm
  [[ "$requested" =~ ^[[:xdigit:]]{7,40}$ ]] || die "Pass an approved Git commit hash."
  [[ "$env_file" == /* ]] || die "REQUEST_FORM_ENV_FILE must be absolute."
  env_file=$(realpath -e -- "$env_file")
  [[ "$env_file" != "$release_root/"* ]] || die "Use a shared environment file outside the release tree."
  validate_env "$env_file"
  git -C "$repo" fetch origin refs/heads/master
  revision=$(git -C "$repo" rev-parse --verify "${requested}^{commit}")
  git -C "$repo" merge-base --is-ancestor "$revision" FETCH_HEAD ||
    die "The requested commit is not on the fetched origin/master."
  git -C "$repo" cat-file -e "$revision:src/lib/requestFormUploads.server.ts" ||
    die "This revision does not yet support shared attachment storage."

  release=$(mktemp -d "$release_root/release.${revision:0:12}.XXXXXXXX")
  printf 'Preparing %s in %s\n' "$revision" "$release"
  git -C "$repo" worktree add --detach "$release" "$revision"
  cd -- "$release"
  [[ ! -e .env && ! -L .env ]] || die "The release unexpectedly contains .env."
  ln -s -- "$env_file" .env

  npm ci --include=dev
  env -u DATABASE_URL -u PRISMA_DB_PROVIDER -u IMPORT_UPLOADS_DIR npm run prisma:generate:postgres
  env -u DATABASE_URL -u PRISMA_DB_PROVIDER -u IMPORT_UPLOADS_DIR \
    REQUEST_FORM_UPLOADS_DIR="$uploads" npm run build
  [[ -s .next/BUILD_ID ]] || die "A production build was not created."
  printf '%s\n' "$revision" > .deploy-ready
  printf 'Prepared release: %s\n' "$release"
  echo "The running app has not changed."
}

verify_target() {
  local target=$1
  [[ -s "$target/.next/BUILD_ID" ]] || die "Missing production build: $target"
  if [[ "$target" != "$repo" ]]; then
    [[ "$(dirname -- "$target")" == "$release_root" && -f "$target/.deploy-ready" ]] ||
      die "Target is not a prepared release: $target"
    [[ "$(git -C "$target" rev-parse HEAD)" == "$(<"$target/.deploy-ready")" ]] ||
      die "The checkout no longer matches its prepared build."
  fi
  validate_env "$target/.env"
}

start_from() {
  env -u DATABASE_URL -u PRISMA_DB_PROVIDER -u IMPORT_UPLOADS_DIR \
    PLAYWRIGHT_HEADLESS=false REQUEST_FORM_UPLOADS_DIR="$uploads" PORT=3000 \
    pm2 start 'xvfb-run -a npm start -- --hostname 127.0.0.1 --port 3000' --name "$app" --cwd "$1"
}

running_directory() {
  local pid
  pid=$(pm2 pid "$app") || return 1
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || return 1
  realpath -e -- "/proc/$pid/cwd"
}

wait_ready() {
  local target=$1 code attempt
  for ((attempt = 0; attempt < 25; attempt++)); do
    code=$(curl --silent --max-time 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/ || true)
    if [[ "$code" == 200 && "$(running_directory 2>/dev/null)" == "$target" ]]; then
      return 0
    fi
    sleep 1
  done
  return 1
}

switch_release() {
  local mode=$1 target=$2 previous
  require git node pm2 xvfb-run curl
  target=$(realpath -e -- "$target")
  [[ "$mode" == rollback || "$target" != "$repo" ]] ||
    die "Use activate with a prepared release, not the original checkout."
  verify_target "$target"

  previous=$(running_directory) || die "Cannot identify a single running $app process for rollback."
  verify_target "$previous"
  [[ "$target" != "$previous" ]] || die "This build is already the active checkout."
  check_database_transition "$mode" "$previous" "$target"
  printf 'Switching %s from %s to %s\n' "$app" "$previous" "$target"
  pm2 delete "$app"

  if start_from "$target" && wait_ready "$target"; then
    printf 'Loopback HTTP 200. Previous build: %s\n' "$previous"
    echo "Verify the form over HTTPS before saving the PM2 process list."
    return
  fi

  printf 'New build did not respond. Restoring %s.\n' "$previous" >&2
  if pm2 describe "$app" >/dev/null 2>&1 && ! pm2 delete "$app"; then
    die "Could not stop the failed release. Check PM2 before restarting anything."
  fi
  if ! start_from "$previous" || ! wait_ready "$previous"; then
    die "The previous build did not recover. Check: pm2 logs $app --lines 50 --nostream"
  fi
  die "The rollout failed; the previous build is responding on loopback."
}

migration_applied=0
rollback_compatible=0

check_database_transition() {
  local mode=$1 previous=$2 target=$3 before after diff_status
  local -a paths=(prisma/schema.prisma prisma/migrations prisma/postgresql)
  git -C "$previous" diff --quiet HEAD -- "${paths[@]}" ||
    die "Active checkout has local database schema edits; review them before switching releases."
  git -C "$target" diff --quiet HEAD -- "${paths[@]}" ||
    die "Target checkout has local database schema edits; review them before switching releases."
  before=$(git -C "$previous" rev-parse --verify HEAD) || die "Cannot read the active revision."
  after=$(git -C "$target" rev-parse --verify HEAD) || die "Cannot read the target revision."
  if git -C "$repo" diff --quiet "$before" "$after" -- "${paths[@]}"; then
    return 0
  else
    diff_status=$?
    [[ "$diff_status" == 1 ]] || die "Could not compare the database schema between releases."
  fi
  if [[ "$mode" == activate && "$migration_applied" != 1 ]]; then
    die "Database schema changed. Apply and verify the reviewed production PostgreSQL migration first, then pass --migration-applied."
  fi
  [[ "$rollback_compatible" == 1 ]] ||
    die "Database schema changed. Confirm both builds can run against the migrated database, then pass --rollback-compatible."
}

case "${1:-}" in
  ""|-h|--help) usage; exit 0 ;;
  prepare) [[ $# -eq 2 ]] || { usage; exit 2; } ;;
  activate|rollback)
    [[ $# -ge 3 && "$3" == --apply ]] || { usage; exit 2; }
    for option in "${@:4}"; do
      case "$option" in
        --migration-applied) [[ "$1" == activate ]] || { usage; exit 2; }; migration_applied=1 ;;
        --rollback-compatible) rollback_compatible=1 ;;
        *) usage; exit 2 ;;
      esac
    done
    ;;
  *) usage; exit 2 ;;
esac

require realpath flock
[[ "$(id -un)" == brand ]] || die "Run as brand, not sudo."
host=$(hostname -s)
[[ "${host,,}" == usifhqtsagrqt01 ]] || die "Unexpected host: $host"
[[ "$uploads" == /* && -d "$uploads" && -r "$uploads" && -w "$uploads" ]] ||
  die "Choose an existing, writable shared uploads directory using an absolute path."
uploads=$(realpath -e -- "$uploads")
mkdir -p -- "$release_root"
release_root=$(realpath -e -- "$release_root")
repo=$(realpath -e -- "$repo")
[[ "$uploads" != "$release_root" && "$uploads" != "$release_root/"* ]] ||
  die "Uploads cannot live inside a release directory."
exec 9>"$release_root/.deploy.lock"
flock -n 9 || die "Another New Request Form deployment is in progress."

case "$1" in
  prepare) prepare "$2" ;;
  activate|rollback) switch_release "$1" "$2" ;;
esac
