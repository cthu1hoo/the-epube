The Epube
=========

Self-hosted web EPUB reader backed by a Calibre library.

Features
--------

- Reads metadata and books from a Calibre library (metadata.db + books directory)
- Full EPUB reader with pagination, table of contents, and search within books
- Offline/PWA support via service worker and IndexedDB caching
- Reading progress tracking per user, synced between sessions
- Favorites system
- Multi-user authentication (local or OpenID Connect)
- Downloads in any format Calibre holds (EPUB, MOBI, etc.)
- Series and author browsing with search
- Night mode, customizable font family/size/line-height
- Word definition lookup via optional dictionary service (dictd)

Requirements
------------

- PHP 7.1+
- SQLite or PostgreSQL
- A Calibre library directory
- HTTPS recommended (required for service worker registration)

Installation
------------

1. Clone this repository.
2. Run `npm install && make assets`.
3. Copy `.env-dist` to `.env` and configure paths and credentials.
4. Ensure the `db/` directory is writable (for SQLite) or set `EPUBE_DB_TYPE=pgsql` for PostgreSQL.
5. Point your web server at the repository root.

Docker
------

`compose.prod.yaml` is the production stack: it pulls pre-built images from
GHCR (built by the GitHub Actions workflow in `.github/workflows/docker.yml`),
so no local build or npm install is required — just a `.env`.

    cp .env-dist .env   # edit to your liking
    docker compose -f compose.prod.yaml up -d

Pull again (`docker compose pull && docker compose up -d`) to pick up new
releases, or pin a tag via `APP_IMAGE`/`WEB_IMAGE`/`DICT_IMAGE` in `.env`.
The default setup includes PostgreSQL, the application, a dictionary server,
and an Nginx frontend. See `.env-dist` for configuration options.

Development
-----------

`compose.dev.yaml` is the dev stack: the working tree is bind-mounted into the
`app` and `web-nginx` containers, so code edits are live on reload without an
image rebuild. PostgreSQL is exposed on `127.0.0.1:15432`.

    make up
    # or pick targets yourself via the auto-detected compose driver:
    make logs   # follow app logs

(`make help` lists all targets; docker/podman is auto-detected.)

Both files are plain Compose with no `!override` YAML tag, so they also work
with `podman-compose`, which concatenates files and keeps the last entry per
mount target.

If your working tree is not owned by uid 1000, set `OWNER_UID`/`OWNER_GID` in
`.env` so the `app` container matches it.

Tests
-----

    make test              # unit tests
    make test-integration  # integration tests

The integration runner starts a throwaway PostgreSQL cluster on port 55432 and a
PHP development server on port 9080, so it needs PostgreSQL server binaries
(`initdb`, `pg_ctl`) on the machine that runs it. The development server forks
`PHP_CLI_SERVER_WORKERS=4` workers, which is what lets a request handler call
back into the same server.

PostgreSQL refuses to run as root, so when the runner is invoked as root it drops
the server process to an unprivileged system user (`postgres` by default, override
with `__EPUBE_PG_OS_USER`). This is what makes `make test-integration` work
inside a devcontainer; CI reaches the same result by switching to an unprivileged
user before calling the runner.

License
-------

GNU GPL version 3. See COPYING for details.

Copyright (c) 2017 Andrew Dolgov (unless explicitly stated otherwise).
