<?php
	set_include_path(dirname(__DIR__) ."/include" . PATH_SEPARATOR .
	get_include_path());

	putenv("IS_TESTING=true");

	require_once "common.php";

	// Stub validate_session() for unit tests (no DB needed).
	// Integration tests load sessions.php which defines the real function.
	if (!function_exists('validate_session')) {
		function validate_session() : bool {
			return !empty($_SESSION["owner"]) && !empty($_SESSION["pass_hash"]);
		}
	}
