<?php
use PHPUnit\Framework\TestCase;

abstract class DbTestCase extends TestCase {

	protected function setUp(): void {
		$_SESSION['uid'] = 1;
	}

	protected function tearDown(): void {
		unset($_SESSION['uid']);
	}
}
