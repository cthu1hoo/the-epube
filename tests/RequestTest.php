<?php
use PHPUnit\Framework\TestCase;

final class RequestTest extends TestCase
{
	// ── getQueryParams() ─────────────────────────────────────────────────────

	public function test_get_query_params_returns_get(): void
	{
		$_GET = ['foo' => 'bar', 'page' => '1'];
		$request = new Request();
		$this->assertEquals(['foo' => 'bar', 'page' => '1'], $request->getQueryParams());
	}

	public function test_get_query_params_empty(): void
	{
		$_GET = [];
		$request = new Request();
		$this->assertEquals([], $request->getQueryParams());
	}

	// ── getServerParams() ────────────────────────────────────────────────────

	public function test_get_server_params_returns_server(): void
	{
		$_SERVER = ['REQUEST_METHOD' => 'POST', 'SCRIPT_NAME' => '/backend.php'];
		$request = new Request();
		$this->assertEquals(['REQUEST_METHOD' => 'POST', 'SCRIPT_NAME' => '/backend.php'], $request->getServerParams());
	}

	// ── getCookieParams() ────────────────────────────────────────────────────

	public function test_get_cookie_params_returns_cookies(): void
	{
		$_COOKIE = ['session' => 'abc123'];
		$request = new Request();
		$this->assertEquals(['session' => 'abc123'], $request->getCookieParams());
	}

	// ── getParsedBody() ──────────────────────────────────────────────────────

	public function test_get_parsed_body_merges_get_and_post(): void
	{
		$_GET = ['op' => 'list'];
		$_POST = ['limit' => '10'];
		$request = new Request();
		$body = $request->getParsedBody();
		$this->assertEquals('list', $body['op']);
		$this->assertEquals('10', $body['limit']);
	}

	public function test_get_parsed_body_post_overrides_get(): void
	{
		$_GET = ['op' => 'list'];
		$_POST = ['op' => 'getinfo'];
		$request = new Request();
		$body = $request->getParsedBody();
		// array_merge: second array values override first
		$this->assertEquals('getinfo', $body['op']);
	}

	public function test_get_parsed_body_only_get(): void
	{
		$_GET = ['op' => 'list'];
		$_POST = [];
		$request = new Request();
		$this->assertEquals(['op' => 'list'], $request->getParsedBody());
	}

	public function test_get_parsed_body_only_post(): void
	{
		$_GET = [];
		$_POST = ['op' => 'perform-login'];
		$request = new Request();
		$this->assertEquals(['op' => 'perform-login'], $request->getParsedBody());
	}

	// ── getAttribute() ───────────────────────────────────────────────────────

	public function test_get_attribute_returns_value_from_body(): void
	{
		$_POST = ['op' => 'list'];
		$request = new Request();
		$this->assertEquals('list', $request->getAttribute('op'));
	}

	public function test_get_attribute_returns_default_when_missing(): void
	{
		$_POST = [];
		$request = new Request();
		$this->assertNull($request->getAttribute('missing'));
	}

	public function test_get_attribute_returns_custom_default(): void
	{
		$_POST = [];
		$request = new Request();
		$this->assertEquals('default_value', $request->getAttribute('missing', 'default_value'));
	}

	// ── withAttribute() ──────────────────────────────────────────────────────

	public function test_with_attribute_returns_clone(): void
	{
		$_POST = ['op' => 'list'];
		$request = new Request();
		$newRequest = $request->withAttribute('limit', 10);
		$this->assertNotSame($request, $newRequest);
	}

	public function test_with_attribute_sets_value(): void
	{
		$_POST = ['op' => 'list'];
		$request = new Request();
		$newRequest = $request->withAttribute('limit', 10);
		$this->assertEquals(10, $newRequest->getAttribute('limit'));
	}

	public function test_with_attribute_does_not_mutate_original(): void
	{
		$_POST = ['op' => 'list'];
		$request = new Request();
		$request->withAttribute('limit', 10);
		$this->assertNull($request->getAttribute('limit'));
	}

	public function test_with_attribute_preserves_existing_attributes(): void
	{
		$_POST = ['op' => 'list'];
		$request = new Request();
		$newRequest = $request->withAttribute('limit', 10);
		$this->assertEquals('list', $newRequest->getAttribute('op'));
		$this->assertEquals(10, $newRequest->getAttribute('limit'));
	}

	public function test_with_attribute_overwrites_existing(): void
	{
		$_POST = ['op' => 'list'];
		$request = new Request();
		$newRequest = $request->withAttribute('op', 'getinfo');
		$this->assertEquals('getinfo', $newRequest->getAttribute('op'));
	}
}
