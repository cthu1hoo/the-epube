<?php
	header("Content-type: text/json");

	require_once __DIR__ . "/include/common.php";
	require_once __DIR__ . "/include/sessions.php";

	Config::sanity_check();

	define('STATIC_EXPIRES', 86400*14);
	define('PAGE_RESET_PROGRESS', -1);

	$op = $_REQUEST["op"] ?? "";

	$router = new Router();
	$router->addMiddleware(new CsrfMiddleware());

	$router->addRoute("perform-login", new \Handler\LoginHandler());
	$router->addRoute("perform-oidc-login", new \Handler\LoginHandler());
	$router->addRoute("oidc-login-callback", new \Handler\LoginHandler());
	$router->addRoute("healthz", new \Handler\HealthzHandler());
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
