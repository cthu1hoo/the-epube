<?php
use PHPUnit\Framework\TestCase;

final class LogoutHandlerTest extends ApiTestCase
{
	// ── Successful logout ─────────────────────────────────────────────────────

	public function test_logout_returns_ok(): void
	{
		// Step 1: Login (response includes csrf_token)
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);

		$this->assertEquals(200, $status);
		$this->assertEquals('ok', $body['result'] ?? null);
		$csrfToken = $body['csrf_token'] ?? null;
		$this->assertNotNull($csrfToken);

		// Step 2: Logout
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'logout',
		], $csrfToken);

		$this->assertEquals(200, $status);
		$this->assertEquals('ok', $body['result'] ?? null);
	}

	// ── Session is destroyed after logout ─────────────────────────────────────

	public function test_logout_destroys_session(): void
	{
		// Step 1: Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$this->assertEquals(200, $status);
		$csrfToken = $body['csrf_token'] ?? null;

		// Step 2: Logout
		$this->post($this->apiUrl, [
			'op' => 'logout',
		], $csrfToken);

		// Step 3: Try an auth-required operation → should be 401
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'list',
		]);

		$this->assertEquals(401, $status);
	}

	// ── Logout without authentication ─────────────────────────────────────────

	public function test_logout_without_auth(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'logout',
		]);

		$this->assertEquals(401, $status);
		$this->assertArrayHasKey('error', $body);
	}

	// ── Double logout ─────────────────────────────────────────────────────────

	public function test_double_logout_second_fails(): void
	{
		// Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);
		$csrfToken = $body['csrf_token'] ?? null;

		// First logout
		[$status1, $body1] = $this->post($this->apiUrl, [
			'op' => 'logout',
		], $csrfToken);

		$this->assertEquals(200, $status1);
		$this->assertEquals('ok', $body1['result'] ?? null);

		// Second logout — session already destroyed → 401
		[$status2, $body2] = $this->post($this->apiUrl, [
			'op' => 'logout',
		], $csrfToken);

		$this->assertEquals(401, $status2);
	}
}
