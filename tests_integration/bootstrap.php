<?php
	set_include_path(dirname(__DIR__) ."/include" . PATH_SEPARATOR .
	get_include_path());

	require_once "common.php";

	require_once __DIR__ . "/ApiTestCase.php";
	require_once __DIR__ . "/DbTestCase.php";

	// Force Config singleton to re-read the environment variables
	Config::get_instance();
