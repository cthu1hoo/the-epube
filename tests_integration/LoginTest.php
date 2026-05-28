<?php
use PHPUnit\Framework\TestCase;

final class LoginTest extends ApiTestCase
{
	// ── Successful login ──────────────────────────────────────────────────────

	public function test_perform_login_success(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'test',
		]);

		$this->assertEquals(200, $status);
		$this->assertEquals('ok', $body['result'] ?? null);
		$this->assertEquals('test', $body['user'] ?? null);
	}

	// ── Missing parameters ────────────────────────────────────────────────────

	public function test_perform_login_missing_password(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op'   => 'perform-login',
			'user' => 'test',
		]);

		$this->assertEquals(400, $status);
		$this->assertArrayHasKey('error', $body);
	}

	public function test_perform_login_missing_username(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'password' => 'test',
		]);

		$this->assertEquals(400, $status);
		$this->assertArrayHasKey('error', $body);
	}

	public function test_perform_login_no_params(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op' => 'perform-login',
		]);

		$this->assertEquals(400, $status);
		$this->assertArrayHasKey('error', $body);
	}

	// ── Invalid credentials ───────────────────────────────────────────────────

	public function test_perform_login_wrong_password(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'test',
			'password' => 'wrongpassword',
		]);

		$this->assertEquals(401, $status);
		$this->assertArrayHasKey('error', $body);
	}

	public function test_perform_login_nonexistent_user(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'nonexistent',
			'password' => 'test',
		]);

		$this->assertEquals(401, $status);
		$this->assertArrayHasKey('error', $body);
	}

	// ── Username case-insensitivity ───────────────────────────────────────────

	public function test_perform_login_uppercase_username(): void
	{
		[$status, $body] = $this->post($this->apiUrl, [
			'op'       => 'perform-login',
			'user'     => 'TEST',
			'password' => 'test',
		]);

		$this->assertEquals(200, $status);
		$this->assertEquals('ok', $body['result'] ?? null);
		// username is normalised to lowercase
		$this->assertEquals('test', $body['user'] ?? null);
	}
}
