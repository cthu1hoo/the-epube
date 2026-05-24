<?php
	if (!isset($_COOKIE['epube_sid'])) {
		header($_SERVER["SERVER_PROTOCOL"]." 401 Unauthorized");
		echo "Unauthorized";
		exit;
	}

	header("Content-type: text/json");

	require_once __DIR__ . "/include/common.php";
	require_once __DIR__ . "/include/sessions.php";

	Config::sanity_check();

	define('STATIC_EXPIRES', 86400*14);
	define('PAGE_RESET_PROGRESS', -1);

	if (!validate_session()) {
		header($_SERVER["SERVER_PROTOCOL"]." 401 Unauthorized");
		echo "Unauthorized";
		exit;
	}

	$op = $_REQUEST["op"] ?? "";

	$router = new Router();
	$router->addMiddleware(new CsrfMiddleware());

	$router->addRoute("cover", new \Handler\CoverHandler());
	$router->addRoute("getinfo", new \Handler\GetinfoHandler());
	$router->addRoute("list", new \Handler\ListHandler());
	$router->addRoute("togglefav", new \Handler\TogglefavHandler());
	$router->addRoute("download", new \Handler\DownloadHandler());
	$router->addRoute("getpagination", new \Handler\GetpaginationHandler());
	$router->addRoute("storepagination", new \Handler\StorepaginationHandler());
	$router->addRoute("deletepagination", new \Handler\DeletepaginationHandler());
	$router->addRoute("getlastread", new \Handler\GetlastreadHandler());
	$router->addRoute("storelastread", new \Handler\StorelastreadHandler());
	$router->addRoute("define", new \Handler\DefineHandler());
	$router->addRoute("logout", new \Handler\LogoutHandler());

	$router->dispatch($op);
