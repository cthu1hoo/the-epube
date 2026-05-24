<?php
	if (!isset($_COOKIE['epube_sid'])) {
		header("Location: login.php");
		exit;
	}

	require_once __DIR__ . "/include/common.php";
	require_once __DIR__ . "/include/sessions.php";

	Config::sanity_check();

	if (!validate_session()) {
		header("Location: login.php");
		exit;
	}

	$owner = $_SESSION["owner"] ?? "";

	if (basename(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)) != 'index.php') {
		header('Location: index.php');
		exit;
	}

	setcookie("epube_csrf_token", $_SESSION["csrf_token"], time() + Config::get(Config::SESSION_LIFETIME),
		"/", "", Config::is_server_https());

    $check_files_mtime = [
		'manifest.json',
		'worker.js',
		'img/ic_launcher_web.png',
		'img/favicon.png',
		'read.html',
		'dist/app.min.js',
		'dist/app.min.css',
		'dist/app-libs.min.js',
		'dist/reader_iframe.min.css',
		'offline.html',
		'lib/bootstrap/v3/css/bootstrap-theme.min.css',
		'lib/bootstrap/v3/css/bootstrap.min.css',
		'lib/bootstrap/v3/css/theme-dark.min.css',
		'lib/bootstrap/v3/fonts/glyphicons-halflings-regular.woff2'
	];

	$check_files_mtime = array_merge($check_files_mtime, glob('lib/fonts/*'));
	$check_files_mtime = array_filter($check_files_mtime, "file_exists");

	$build_timestamp = filemtime("dist/app.min.js");

	$mode = htmlspecialchars($_REQUEST["mode"] ?? "");
	$query = htmlspecialchars($_REQUEST["query"] ?? "");
	$offset = (int) ($_REQUEST["offset"] ?? 0);
?>
<!DOCTYPE html>
<html>
<head>
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<link href="lib/bootstrap/v3/css/bootstrap.min.css" rel="stylesheet" media="screen">
	<link id="theme_css" href="lib/bootstrap/v3/css/theme-dark.min.css" rel="stylesheet" media="screen">
	<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
	<script src="dist/app-libs.min.js"></script>
	<title>The Epube</title>
	<link type="text/css" rel="stylesheet" media="screen" href="dist/app.min.css" />
	<link rel="shortcut icon" type="image/png" href="img/favicon.png" />
	<link rel="manifest" href="manifest.json">
	<meta name="mobile-web-app-capable" content="yes">
	<script src="dist/app.min.js"></script>
	<script type="text/javascript">
		'use strict';

		const App = new AppClass();

		if ('serviceWorker' in navigator) {
			navigator.serviceWorker
				.register('worker.js')
				.then(function() {
					console.log("service worker registered");

					$(document).ready(function() {
						App.cached_urls = JSON.parse('<?= json_encode($check_files_mtime) ?>');
						App.index_mode = "<?= $mode ?>";
						App.version = "<?= Config::get_version(true) ?>";
						App.buildTimestamp = "<?= $build_timestamp ?>";
						App.index_query = "<?= $query ?>";
						App.index_offset = <?= $offset ?>;
						App.init();
					});
				});
		} else {
			alert("Service worker support missing in browser (are you using plain HTTP?).");
		}
	</script>
</head>
<body class="epube-index">

<div class="navbar navbar-default navbar-static-top">
<div class="container">
	<div class="navbar-header">
		<span class="navbar-brand"><a title="v<?= Config::get_version(true) ?>" href="?">The Epube</a></span>

		<button type="button" class="navbar-toggle collapsed" data-toggle="collapse" data-target="#nav-collapse" aria-expanded="false">
			<span class="sr-only">Toggle navigation</span>
			<span class="icon-bar"></span>
			<span class="icon-bar"></span>
			<span class="icon-bar"></span>
		</button>

	</div>

	<?php
		$fav_active = $mode == "favorites" ? "active" : "";
		$index_active = $mode != "favorites" ? "active" : "";
	?>

	<div class="collapse navbar-collapse" id="nav-collapse">

		<ul class="nav navbar-nav">
			<li class="<?= $index_active ?>"><a href="index.php">All</a></li>
			<li class="<?= $fav_active ?>"><a href="index.php?mode=favorites">Favorites</a></li>
			<li><a href="offline.html">Local</a></li>
		</ul>

		<form class="navbar-form navbar-right">
			<div class="input-group">
				<input type="text" name="query" class="form-control" placeholder="Search for..."
					value="<?= htmlspecialchars($query) ?>">
				<input type="hidden" name="mode" value="<?= $mode ?>">
				<span class="input-group-btn">
					<button type="submit" class="btn btn-default">Go</button>
				</span>
			</div>
		</form>

		<ul class="nav navbar-nav navbar-right">
			<li><a href="#" title="Refresh script cache" class="refresh_cache_link">
				<span class="glyphicon glyphicon-refresh"></span> <span class='hidden-sm hidden-md hidden-lg'>Refresh script cache</span></a></li>
			</li>
			<?php if ($mode !== "favorites") { ?>
				<li><a href="#" class="logout_link" title="Log out">
					<span class="glyphicon glyphicon-log-out"></span> <span class='hidden-sm hidden-md hidden-lg'>Log out</span>
				</a></li>
			<?php } ?>
			<?php if ($mode == "favorites") { ?>
				<li><a href="#" class="download_all_link" title="Download all">
					<span class="glyphicon glyphicon-download-alt text-primary"></span> <span class='hidden-sm hidden-md hidden-lg'>Download all</span>
				</a></li>
			<?php } ?>
		</ul>
	</div>

</div>
</div>

<div class="epube-app-filler"></div>

<div class="container container-main">

<form class="form-inline separate-search" style="display : none">
    <div class="input-group">
        <input type="text" name="query" class="form-control" placeholder="Search for..."
               value="<?= htmlspecialchars($query) ?>">
        <input type="hidden" name="mode" value="<?= $mode ?>">
        <span class="input-group-btn">
                <button type="submit" class="btn btn-default">Go</button>
        </span>
    </div>
</form>

<div class="modal fade" id="summary-modal" tabindex="-1" role="dialog">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <button type="button" class="close" data-dismiss="modal" aria-label="Close"><span aria-hidden="true">&times;</span></button>
        <h4 class="modal-title">Summary</h4>
      </div>
      <div class="modal-body">
			<div class="book-summary"> </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-default" data-dismiss="modal">Close</button>
      </div>
    </div>
  </div>
</div>

<div style="display : none" class="alert alert-info dl-progress"></div>

<div id="books_container" class="row display-flex"></div>

<ul class="pager">
	<li class="previous disabled"><a href="#">&larr; Previous</a></li>
	<li class="next"><a href="#">&rarr; Next</a></li>
</ul>
</div>
</body>
</html>
