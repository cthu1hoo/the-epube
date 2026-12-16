# Frontend theme facelift plan

Goal: drop the two third-party theme stylesheets (`bootstrap-theme.min.css`,
`theme-dark.min.css`) and the `#theme_css` swap machinery; ship one
Less-generated stylesheet (Bootstrap 3 core + modern skin) with dark mode
driven by a `body.theme-dark` class and CSS variables. Markup stays v3.

Sources: `lib/bootstrap/v3/less/` (from bootstrap v3.4.1 release zip),
`css/app.less`, `css/themes.less`, `css/reader_iframe.less`, `build.js`.

## Phase 1 — Build bootstrap from Less (no visual change) — DONE

- [x] Add Less entry `css/bootstrap.less` that imports
      `../lib/bootstrap/v3/less/bootstrap.less` with `paths` covering
      `lib/bootstrap/v3/less/`. (Note: imports variables.less first, then
      overrides, then the component list — a plain bootstrap.less import
      gets clobbered by Less' last-definition-wins.)
- [x] Wire it into `build.js` (`LESS_FILES`), output `dist/bootstrap.min.css`
      (also added to `CACHE_ASSETS`).
- [x] Verify compiled core matches the vendored css: brand palette preserved
      via `@brand-primary: #007d71` (the vendored build was a customized
      3.3.7); remaining diff is the expected 3.3.7→3.4.1 normalize changes
      and vendor-prefix cleanup.
- [x] Point `index.html`, `login.php`, `read.html`, `offline.html`,
      `classes/Config.php` at `dist/bootstrap.min.css`.
- [x] Smoke-test in Chromium: index.html renders, dark theme applies,
      teal brand intact. phpstan clean, phpunit 230 tests OK.

## Phase 2 — Modern skin (visible facelift, still one theme) — DONE

- [x] `css/theme-vars.less` — shared variable overrides (brand `#007d71`,
      system font stack, larger radii, flat navbar), imported by both
      `css/bootstrap.less` and `css/skin.less`.
- [x] `css/skin.less` — component overrides loaded via `app.less` (beats the
      legacy theme stylesheets on equal specificity): flat buttons (no
      gradients/shadows/text-shadows), flat navbar, softer panel/well/thumbnail
      shadows, brand-colored focus ring, antialiased system fonts.
- [x] Verified in Chromium: buttons flat + 6px radius, font stack applied,
      navbar radius 0. Screenshots: /tmp/pw-epube/skin-v1.png, skin-v2.png.

## Phase 3 — CSS variables + body class, kill the swap — DONE

- [x] `:root` / `html.theme-dark` token blocks in `css/themes.less`
      (`--app-bg`, `--app-fg`, `--app-link`) plus a compact dark override
      layer (navbar, dropdowns, panels, modal, forms, buttons, well, img
      invert hack).
- [x] `src/app.ts` `applyNightMode()`: `document.documentElement.classList
      .toggle("theme-dark", isNight)` — no stylesheet reload, no flash.
- [x] `login.php`: inline script toggles the same class (is_night comes from
      matchMedia/EpubeApp, i.e. client-side, so no server-rendered class).
- [x] `#theme_css` links removed from `index.html`, `login.php`,
      `offline.html`; `bootstrap-theme.min.css` links removed from
      `read.html` and `classes/Config.php` (sanity-failed page).
- [x] Deleted `bootstrap-theme*.css` and `theme-dark*.css`; also removed the
      now-unreferenced vendored `bootstrap.css`/`bootstrap.min.css` (pages
      use `dist/bootstrap.min.css`).
- [x] `body.theme-gray` deleted (confirmed dead); reader theme classes
      (`theme-night`, `theme-mocca`, `theme-plan9`, `theme-sepia`,
      `theme-light`, `theme-default`) kept — they're set by `reader.ts`.
- [x] Fixed two regressions found in browser test: dark background now hits
      `body` (not just `html`), and `@icon-font-path` repointed for the CSS
      move to `dist/` (glyphicons 404).
- [x] Cache: no `CACHE_ASSETS` changes needed (theme CSS was never listed);
      `CACHE_VERSION` is timestamp-based, bumps automatically per build.
- [x] `npx tsc` clean, phpstan clean, 230 phpunit tests OK, Chromium smoke
      test: light + dark both render, zero 404s.

## Phase 4 — Reader iframe theming — DONE

- [x] `src/app.ts`: `readUrl` carries `&night=0|1` from the parent's current
      `html.theme-dark` state.
- [x] `src/reader.ts`: reader maps `night=1` (or `EpubeApp.isNightMode()`
      fallback, kept for the wrapper) to the existing `theme-night` body
      class; reader chrome and epub content iframe pick it up through the
      existing `.theme-night-common` machinery.
- [x] `css/reader_iframe.less` keeps importing `themes.less` — the reader
      content themes (`theme-mocca`, `theme-sepia`, …) live there and are
      set by `reader.ts`; the app skin is irrelevant inside epub content.
- Note: end-to-end reader test needs the PHP backend stack (docker compose);
  the change is compile-verified (`tsc` clean, bundle contains both hooks).

## Phase 5 — Cleanup & verification — DONE

- [x] Dead swap paths gone; `EpubeApp.isNightMode()` kept only where it's
      the actual source of truth (`app.ts` initNightMode, reader fallback).
- [x] `npm run build` clean; Chromium smoke test in both themes, no 404s.
- [x] `npx tsc` clean, phpstan clean, phpunit 230 tests OK,
      phpunit:integration 86 tests OK.
- [x] `LESSONS_LEARNED.md` created.

## Risks / notes

- v3.4.0 → v3.4.1 core diff: small, but Phase 1 exists precisely to catch it.
- The service worker precaches `dist/app.min.css`; changing the stylesheet
  layout means clients must get the new cache version — handled by the
  existing `CACHE_VERSION` mechanism, just don't forget Phase 3's last box.
- `body.theme-default` / `body.theme-gray` in `themes.less`: confirmed dead —
  not set anywhere in the-epube or the android wrapper; safe to delete in
  Phase 3.