<?php
use PHPUnit\Framework\TestCase;

final class LogoutHandlerTest extends ApiTestCase
{
	// ── Successful logout ─────────────────────────────────────────────────────

	public function test_logout_returns_ok(): void
	{
		$cookieFile = tempnam(sys_get_temp_dir(), 'epube_cookie_');

		// Step 1: Login
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		], $cookieFile);

		$this->assertEquals(200, $status);
		$this->assertEquals('ok', $body['result'] ?? null);

		// Step 2: Logout
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'logout',
		], $cookieFile);

		print_r($body);

		$this->assertEquals(200, $status);
		$this->assertEquals('ok', $body['result'] ?? null);

		unlink($cookieFile);
	}

	// ── Session is destroyed after logout ─────────────────────────────────────

	public function test_logout_destroys_session(): void
	{
		$cookieFile = tempnam(sys_get_temp_dir(), 'epube_cookie_');

		// Step 1: Login
		$this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test1',
		], $cookieFile);

		// Step 2: Logout
		$this->post($this->apiUrl, [
			'op' => 'logout',
		], $cookieFile);

		// Step 3: Try an auth-required operation → should be 401
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'list',
		], $cookieFile);

		$this->assertEquals(401, $status);

		unlink($cookieFile);
	}

	// ── Logout without authentication ─────────────────────────────────────────

	public function test_logout_without_auth(): void
	{
		$cookieFile = tempnam(sys_get_temp_dir(), 'epube_cookie_');

		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'logout',
		], $cookieFile);

		$this->assertEquals(401, $status);
		$this->assertArrayHasKey('error', $body);

		unlink($cookieFile);
	}

	// ── Double logout ─────────────────────────────────────────────────────────

	public function test_double_logout_second_fails(): void
	{
		$cookieFile = tempnam(sys_get_temp_dir(), 'epube_cookie_');

		// Login
		$this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		], $cookieFile);

		// First logout
		[$status1, $body1] = $this->post($this->apiUrl, [
			'op' => 'logout',
		], $cookieFile);

		$this->assertEquals(200, $status1);
		$this->assertEquals('OK', $body1['result'] ?? null);

		// Second logout — session already destroyed → 401
		[$status2, $body2] = $this->post($this->apiUrl, [
			'op' => 'logout',
		], $cookieFile);

		$this->assertEquals(401, $status2);

		unlink($cookieFile);
	}
}
