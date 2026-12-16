# Lessons learned

## Frontend / Bootstrap theming (2026-12)

- Less is last-definition-wins: overriding bootstrap variables before
  `@import "bootstrap.less"` gets clobbered because bootstrap re-imports its
  own `variables.less`. Import `variables.less` first, override, then import
  the component list (see `css/bootstrap.less`).
- The previously vendored `bootstrap.min.css` was a *customized* 3.3.7 build
  (teal `#007d71` brand), not stock — recompiling from 3.4.1 sources needs
  the brand variables carried over (`css/theme-vars.less`).
- Moving core CSS into `dist/` broke glyphicons' relative font path;
  `@icon-font-path` must be repointed (`../lib/bootstrap/v3/fonts/`).
- Dark mode is now `html.theme-dark` + CSS variables (`css/themes.less`);
  the reader (separate document) receives it via `?night=1` on `read.html`.
- Reader body theme classes (`theme-night`, `theme-mocca`, …) are set by
  `src/reader.ts` from localforage — don't delete them as "dead" even though
  nothing in the repo's PHP/HTML sets them.
- `vendor/bin/*` ships non-executable in git; `chmod +x vendor/bin/*` before
  running phpstan/phpunit, and `tests_integration/*.sh` likewise.