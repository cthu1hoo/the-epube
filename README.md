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
2. Run `npm install & npm run build`.
3. Copy `.env-dist` to `.env` and configure paths and credentials.
4. Ensure the `db/` directory is writable (for SQLite) or set `EPUBE_DB_TYPE=pgsql` for PostgreSQL.
5. Point your web server at the repository root.

Docker
------

`compose.prod.yaml` is the production stack: code is baked into the images.

    docker compose -f compose.prod.yaml up -d --build

The default setup includes PostgreSQL, the application, and an Nginx frontend.
See `.env-dist` for configuration options.

Development
-----------

`compose.dev.yaml` is the dev stack: the working tree is bind-mounted into the
`app` and `web-nginx` containers, so code edits are live on reload without an
image rebuild. PostgreSQL is exposed on `127.0.0.1:15432`.

    npm run dev up -d --build
    npm run dev up -d app
    npm run dev logs -f app

(`npm run dev` is shorthand for `docker compose -f compose.dev.yaml`.)

Both files are plain Compose with no `!override` YAML tag, so they also work
with `podman-compose`, which concatenates files and keeps the last entry per
mount target.

If your working tree is not owned by uid 1000, set `OWNER_UID`/`OWNER_GID` in
`.env` so the `app` container matches it.

Tests
-----

    npm run phpunit             # unit tests
    npm run phpunit:integration # integration tests

The integration runner starts a throwaway PostgreSQL cluster on port 55432 and a
PHP development server on port 9080, so it needs PostgreSQL server binaries
(`initdb`, `pg_ctl`) on the machine that runs it. The development server forks
`PHP_CLI_SERVER_WORKERS=4` workers, which is what lets a request handler call
back into the same server.

PostgreSQL refuses to run as root, so when the runner is invoked as root it drops
the server process to an unprivileged system user (`postgres` by default, override
with `__EPUBE_PG_OS_USER`). This is what makes `npm run phpunit:integration` work
inside a devcontainer; CI reaches the same result by switching to an unprivileged
user before calling the runner.

License
-------

GNU GPL version 3. See COPYING for details.

Copyright (c) 2017 Andrew Dolgov (unless explicitly stated otherwise).
