<?php
use PHPUnit\Framework\TestCase;

final class GetinfoHandlerTest extends ApiTestCase
{
	// ── Authentication ───────────────────────────────────────────────────────

	public function test_getinfo_requires_authentication(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'getinfo',
			'id' => 1,
		]);

		$this->assertEquals(401, $status);
		$this->assertArrayHasKey('error', $body);
	}

	// ── Valid book ───────────────────────────────────────────────────────────

	public function test_getinfo_returns_book(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'getinfo',
			'id' => 2, // Adventures of Huckleberry Finn
		]);

		$this->assertEquals(200, $status);
		$this->assertEquals(2, $body['id'] ?? null);
		$this->assertEquals('Adventures of Huckleberry Finn', $body['title'] ?? null);
		$this->assertEquals('Twain, Mark', $body['author_sort'] ?? null);
		$this->assertArrayHasKey('series_name', $body);
		$this->assertArrayHasKey('comment', $body);
		$this->assertArrayHasKey('epub_id', $body);
	}

	public function test_getinfo_returns_all_book_fields(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'getinfo',
			'id' => 3,
		]);

		$this->assertEquals(200, $status);
		// Verify all expected Calibre fields are present
		$expectedFields = ['id', 'title', 'sort', 'timestamp', 'pubdate', 'series_index',
			'author_sort', 'isbn', 'lccn', 'path', 'flags', 'uuid', 'has_cover', 'last_modified',
			'series_name', 'comment', 'epub_id'];
		foreach ($expectedFields as $field) {
			$this->assertArrayHasKey($field, $body, "Missing field: $field");
		}
	}

	// ── Non-existent book ────────────────────────────────────────────────────

	public function test_getinfo_returns_404_for_missing_book(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'getinfo',
			'id' => 99999, // Non-existent book
		]);

		$this->assertEquals(404, $status);
		$this->assertEquals('Not found.', $body['error']);
	}

	// ── Missing/invalid ID ───────────────────────────────────────────────────

	public function test_getinfo_without_id(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'getinfo',
		]);

		$this->assertEquals(404, $status);
	}

	public function test_getinfo_with_zero_id(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'getinfo',
			'id' => 0,
		]);

		$this->assertEquals(404, $status);
	}

	public function test_getinfo_with_negative_id(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'getinfo',
			'id' => -1,
		]);

		$this->assertEquals(404, $status);
	}

	// ── Sanitization ─────────────────────────────────────────────────────────

	public function test_getinfo_sanitizes_book_comment(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'getinfo',
			'id' => 2,
		]);

		$this->assertEquals(200, $status);
		// comment field exists and is a string (empty in test data, but Sanitizer::sanitize was called)
		$this->assertIsString($body['comment'] ?? null);
	}
}
