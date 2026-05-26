# Integration Test Plan — The Epube

> API endpoints live at `backend.php?op=<handler>`.
> Test scaffold: `tests_integration/run.sh` (starts PostgreSQL + PHP servers, runs PHPUnit).
> Base class: `DbTestCase` (sets `$_SESSION['uid'] = 1`).

---

## Tier 1 — Core read flows (highest value)

### ListHandlerTest — `list` (most-used endpoint)

- [ ] `test_list_returns_books_with_metadata` — verify book fields (title, author_sort, series, etc.)
- [ ] `test_list_with_query_filters_by_title` — search by title
- [ ] `test_list_with_query_filters_by_author` — search by author
- [ ] `test_list_with_query_filters_by_series` — search by series
- [ ] `test_list_with_favorites_mode` — verify it only returns favorited books
- [ ] `test_list_pagination` — verify `limit`/`offset`/`total` work correctly
- [ ] `test_list_empty_when_no_books_match` — empty result set

### GetinfoHandlerTest — `getinfo`

- [ ] `test_getinfo_returns_book_by_id` — verify all fields returned
- [ ] `test_getinfo_returns_404_for_nonexistent_book`

### StorelastreadHandlerTest / GetlastreadHandlerTest — reading progress persistence

- [ ] `test_storelastread_creates_new_record`
- [ ] `test_storelastread_updates_existing_record`
- [ ] `test_storelastread_ignores_older_timestamps`
- [ ] `test_getlastread_returns_stored_position`
- [ ] `test_getlastread_returns_404_when_no_record`

---

## Tier 2 — Favorites & pagination

### TogglefavHandlerTest — `togglefav`

- [ ] `test_togglefav_adds_favorite`
- [ ] `test_togglefav_removes_favorite`
- [ ] `test_togglefav_idempotent_status`

### PaginationHandlerTest — `getpagination` / `storepagination` / `deletepagination`

- [ ] `test_storepagination_saves_data`
- [ ] `test_getpagination_returns_saved_data`
- [ ] `test_deletepagination_removes_data`

---

## Tier 3 — Edge cases & security

### CsrfMiddlewareTest

- [ ] `test_write_operations_require_valid_csrf`
- [ ] `test_read_operations_skip_csrf_check`
- [ ] `test_write_operations_fail_without_csrf_token`

### CoverHandlerTest — `cover`

- [ ] `test_cover_returns_404_for_nonexistent_book`
- [ ] `test_cover_returns_image_when_cover_exists`

### DownloadHandlerTest — `download`

- [ ] `test_download_returns_404_for_nonexistent_file`

### LogoutHandlerTest — `logout`

- [ ] `test_logout_clears_session`
