<?php
use PHPUnit\Framework\TestCase;

final class TogglefavHandlerTest extends ApiTestCase
{
	/**
	 * Query the favorites table via PDO to check if a favorite exists.
	 */
	private function favoriteExists(int $bookId): bool
	{
		$pdo = Db::pdo();
		$sth = $pdo->prepare("SELECT 1 FROM epube_favorites WHERE bookid = ? AND owner = 'test'");
		$sth->execute([$bookId]);
		return (bool) $sth->fetch();
	}

	/**
	 * Remove any existing favorite for a book to ensure clean state.
	 */
	private function removeFavorite(int $bookId): void
	{
		$pdo = Db::pdo();
		$sth = $pdo->prepare("DELETE FROM epube_favorites WHERE bookid = ? AND owner = 'test'");
		$sth->execute([$bookId]);
	}

	// ── Unauthenticated access ──────────────────────────────────────────────

	public function test_togglefav_requires_authentication(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'togglefav',
			'id' => 2,
		]);

		$this->assertEquals(401, $status);
	}

	// ── Toggle on ────────────────────────────────────────────────────────────

	public function test_togglefav_adds_favorite(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);
		$this->assertEquals('ok', $body['result'] ?? null);

		$bookId = 2; // Adventures of Huckleberry Finn

		// Ensure clean state
		$this->removeFavorite($bookId);

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'togglefav',
			'id' => $bookId,
		]);

		$this->assertEquals(200, $status);
		$this->assertEquals($bookId, $body['id'] ?? null);
		$this->assertEquals(1, $body['status'] ?? null);
		$this->assertTrue($this->favoriteExists($bookId));
	}

	// ── Toggle off ───────────────────────────────────────────────────────────

	public function test_togglefav_removes_favorite(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		$bookId = 3; // The Adventures of Sherlock Holmes

		// Ensure favorite exists
		$this->removeFavorite($bookId);
		$this->post($this->apiUrl, [
			'op' => 'togglefav',
			'id' => $bookId,
		]);

		// Toggle off
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'togglefav',
			'id' => $bookId,
		]);

		$this->assertEquals(200, $status);
		$this->assertEquals($bookId, $body['id'] ?? null);
		$this->assertEquals(0, $body['status'] ?? null);
		$this->assertFalse($this->favoriteExists($bookId));
	}

	// ── Toggle again (re-add) ────────────────────────────────────────────────

	public function test_togglefav_re_adds_after_removal(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		$bookId = 4; // Metamorphosis

		// Ensure favorite exists, then remove it
		$this->removeFavorite($bookId);
		$this->post($this->apiUrl, [
			'op' => 'togglefav',
			'id' => $bookId,
		]);
		$this->post($this->apiUrl, [
			'op' => 'togglefav',
			'id' => $bookId,
		]);

		// Toggle back on
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'togglefav',
			'id' => $bookId,
		]);

		$this->assertEquals(200, $status);
		$this->assertEquals($bookId, $body['id'] ?? null);
		$this->assertEquals(1, $body['status'] ?? null);
		$this->assertTrue($this->favoriteExists($bookId));
	}

	// ── Invalid book ID ──────────────────────────────────────────────────────

	public function test_togglefav_with_zero_id(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);

		$bookId = 0;

		// Ensure clean state
		$this->removeFavorite($bookId);

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'togglefav',
			'id' => $bookId,
		]);

		// Handler casts to int, so id=0 is valid — creates a favorite for bookid=0
		$this->assertEquals(200, $status);
		$this->assertEquals(0, $body['id'] ?? null);
		$this->assertEquals(1, $body['status'] ?? null);
		$this->assertTrue($this->favoriteExists($bookId));

		// Clean up
		$this->removeFavorite($bookId);
	}
}
