#!/usr/bin/env bash
#
# Integration test runner for The Epube.
#
# Orchestrates the full lifecycle:
#   1. Start temporary PostgreSQL instance
#   2. Create database and run schema migrations
#   3. Start dict mock server
#   4. Start PHP development server
#   5. Run PHPUnit integration tests
#   6. Clean up everything
#
# PostgreSQL refuses to run as root, so pg_helper.sh drops the server process to
# an unprivileged system user when this script is invoked as root (see
# __EPUBE_PG_OS_USER). That is what makes this runner usable from a devcontainer.
#
# Usage:
#   ./tests_integration/run.sh [--cleanup-only] [--keep-db] [phpunit args...]
#

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# ── Helpers ──────────────────────────────────────────────────────────────────

log() {
	echo "[$(date '+%H:%M:%S')] [run] $*"
}

# ── Configuration ────────────────────────────────────────────────────────────

export PG_PORT=55432
export PHP_PORT1=9080
# The development server forks this many workers, which is what lets a request
# handler make an outgoing HTTP request back to the same server. Keep it above 1.
export PHP_CLI_SERVER_WORKERS=4

export PG_USER="epube_test"
export PG_PASS="epube_test"
export PG_DB="epube_test"

if [[ -n "${__EPUBE_PG_DATA_DIR:-}" ]]; then
	export PG_DATA_DIR="$__EPUBE_PG_DATA_DIR"
fi

PHP_BIN=""

if [[ -n "${__EPUBE_PHP_BIN:-}" ]]; then
	PHP_BIN="${__EPUBE_PHP_BIN}"
else
	# Try common locations for php
	for candidate in \
		"php84" \
		"php8.4" \
		"php" \
	; do
		if command -v $candidate >/dev/null; then
			PHP_BIN=$(command -v $candidate)
			break
		fi
	done
fi

CLEANUP_ONLY=false
KEEP_DB=false
PHPUNIT_ARGS=()

# Parse arguments
while [[ $# -gt 0 ]]; do
	case "$1" in
		--cleanup-only) CLEANUP_ONLY=true; shift ;;
		--keep-db)      KEEP_DB=true; shift ;;
		-*)             PHPUNIT_ARGS+=("$1"); shift ;;
		*)              PHPUNIT_ARGS+=("$1"); shift ;;
	esac
done

# ── Functions ────────────────────────────────────────────────────────────────

cleanup() {
	local RC=$?

	log "Cleaning up ..."

	# Stop PHP server
	if [[ -n "${PHP_SERVER1_PID:-}" ]] && kill -0 "$PHP_SERVER1_PID" 2>/dev/null; then
		log "Stopping PHP server 1 (pid $PHP_SERVER1_PID) ..."
		kill "$PHP_SERVER1_PID" 2>/dev/null || true
		wait "$PHP_SERVER1_PID" 2>/dev/null || true
	fi

	# Stop dict mock server
	if [[ -n "${DICT_MOCK_PID:-}" ]] && kill -0 "$DICT_MOCK_PID" 2>/dev/null; then
		log "Stopping dict mock server (pid $DICT_MOCK_PID) ..."
		kill "$DICT_MOCK_PID" 2>/dev/null || true
		wait "$DICT_MOCK_PID" 2>/dev/null || true
	fi

	# Stop PostgreSQL
	if [[ -n "${PG_HELPER:-}" ]]; then
		"$PG_HELPER" stop 2>/dev/null || true
		if [[ "$KEEP_DB" != "true" ]]; then
			"$PG_HELPER" cleanup 2>/dev/null || true
		fi
	fi

	# if [ $RC != 0 ]; then
	# 	cat "$PROJECT_ROOT/tests_integration/php_server1.log"
	# fi

	rm -f -- "$PROJECT_ROOT/tests_integration/php_server1.log"
	rm -f -- "$PROJECT_ROOT/tests_integration/dict_mock.log"

}

# ── Main ─────────────────────────────────────────────────────────────────────

# Register cleanup trap
trap cleanup EXIT INT TERM

# Cleanup-only mode
if [[ "$CLEANUP_ONLY" == "true" ]]; then
	log "Cleanup-only mode."
	exit 0
fi

# Ensure we're in the project root
cd "$PROJECT_ROOT"

# Make sure pg_helper is executable
PG_HELPER="$SCRIPT_DIR/pg_helper.sh"

log "═══════════════════════════════════════════════════════"
log "  The Epube Integration Test Runner"
log "═══════════════════════════════════════════════════════"
log "PHP: $PHP_BIN"
log "PG Port: $PG_PORT"
log "PHP Server Port: $PHP_PORT1 (workers: $PHP_CLI_SERVER_WORKERS)"
log "PG Data Dir: ${PG_DATA_DIR:-<auto>}"
log "───────────────────────────────────────────────────────"

# Step 1: Initialize PostgreSQL
log "Step 1/6: Initializing PostgreSQL ..."
"$PG_HELPER" init
"$PG_HELPER" start

# Step 2: Create database user and database
log "Step 2/6: Creating database user and database ..."
"$PG_HELPER" create-user
"$PG_HELPER" create-db

# Step 3: Run schema migrations
log "Step 3/6: Running schema migrations ..."

export EPUBE_BOOKS_DIR="$(pwd)/tests_integration/test_data/books"
export EPUBE_CALIBRE_DB="${EPUBE_BOOKS_DIR}/metadata.db"
export EPUBE_DB_TYPE=pgsql
export EPUBE_DB_HOST=localhost
export EPUBE_DB_PORT=${PG_PORT}
export EPUBE_DB_NAME="${PG_DB}"
export EPUBE_DB_USER="${PG_USER}"
export EPUBE_DB_PASS="${PG_PASS}"
export EPUBE_DB_SSLMODE=disable
export EPUBE_SINGLE_USER_MODE=1
export OTEL_PHP_AUTOLOAD_ENABLED=false
export OTEL_TRACES_EXPORTER=none
export OTEL_METRICS_EXPORTER=none
export OTEL_LOGS_EXPORTER=none
export OTEL_PHP_DISABLED_INSTRUMENTATIONS=pdo,guzzle,psr18,slim,io
export IS_INTEGRATION_TESTING=true
export XDEBUG_MODE=coverage

$PHP_BIN ./update.php --update-schema=force-yes
$PHP_BIN ./update.php --user-add "test:test"

# Step 4: Start dict mock server
log "Step 4/6: Starting dict mock server ..."
DICT_MOCK_PORT=9410
nohup "$PHP_BIN" "$SCRIPT_DIR/dict_mock_server.php" "$DICT_MOCK_PORT" \
	> "$PROJECT_ROOT/tests_integration/dict_mock.log" 2>&1 &
DICT_MOCK_PID=$!
export EPUBE_DICT_SERVER="127.0.0.1:$DICT_MOCK_PORT"

# Wait for dict mock server to be ready.
# The banner probe uses PHP instead of nc(1), which is not installed in every
# development container.
dict_mock_ready() {
	EPUBE_DICT_PROBE_PORT="$DICT_MOCK_PORT" "$PHP_BIN" -r '
		$port = (int) getenv("EPUBE_DICT_PROBE_PORT");
		$sock = @fsockopen("127.0.0.1", $port, $errno, $errstr, 1.0);
		if (!$sock) {
			exit(1);
		}
		stream_set_timeout($sock, 1);
		$banner = trim((string) fgets($sock));
		fclose($sock);
		exit(strncmp($banner, "120", 3) === 0 ? 0 : 1);
	'
}

for i in $(seq 1 20); do
	if dict_mock_ready; then
		log "Dict mock server is ready on port $DICT_MOCK_PORT."
		break
	fi
	if (( i == 20 )); then
		log "Dict mock server did not start in time."
		cat "$PROJECT_ROOT/tests_integration/dict_mock.log" >&2
		exit 1
	fi
	sleep 0.2
done

# Step 5: Start PHP development server
log "Step 5/6: Starting PHP development server on port $PHP_PORT1 ..."

# Start PHP server in background, redirect its output
nohup "$PHP_BIN" -S "0.0.0.0:$PHP_PORT1" -t "$PROJECT_ROOT" \
	> "$PROJECT_ROOT/tests_integration/php_server1.log" 2>&1 &
PHP_SERVER1_PID=$!

# Wait for PHP server to be ready
log "Waiting for PHP server to start ..."
for i in $(seq 1 30); do
	if curl -fs "http://localhost:$PHP_PORT1/backend.php?op=healthz" >/dev/null 2>&1; then
		log "PHP server is ready."
		break
	fi
	if (( i == 30 )); then
		log "PHP server did not start in time. Logs:"
		cat "$PROJECT_ROOT/tests_integration/php_server1.log" >&2
		exit 1
	fi
	sleep 0.5
done

# curl -vsL "http://localhost:$PHP_PORT1/login.php?op=perform-login&user=test&password=test"
# curl -vs "http://localhost:$PHP_PORT1/backend.php?op=healthz"

# Step 6: Run PHPUnit
log "Step 6/6: Running PHPUnit integration tests ..."

# Export env vars for tests
export API_URL="http://localhost:$PHP_PORT1/backend.php"
export APP_URL="http://localhost:$PHP_PORT1"

# Run PHPUnit with the integration testsuite
"$PHP_BIN" -d zend_extension=xdebug vendor/bin/phpunit \
	--configuration "$PROJECT_ROOT/phpunit.integration.xml" \
	"${PHPUNIT_ARGS[@]+"${PHPUNIT_ARGS[@]}"}"
