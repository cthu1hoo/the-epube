<?php
use PHPUnit\Framework\TestCase;

abstract class DbTestCase extends TestCase {

	protected function setUp(): void {
		$_SESSION["owner"] = "test";
	}

	protected function tearDown(): void {
		if (session_status() == PHP_SESSION_ACTIVE)
			session_destroy();

		// reset any possible local config changes
		Config::get_instance()->reload();
	}
}
