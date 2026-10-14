<?php

namespace Handler;

use Config;
use Db;
use PDO;
use Request;
use RequestHandlerInterface;
use Response;

/**
 * Public k8s healthcheck endpoint. Intentionally does NOT implement
 * AuthRequired. Because it is unauthenticated, it must not leak any
 * internals (DSNs, paths, driver errors) — failure details go to the
 * PHP error log, the HTTP response only carries 200/503.
 */
class HealthzHandler implements RequestHandlerInterface
{
    public function handle(Request $request): Response
    {
        $healthy = true;

        // Test Calibre SQLite database
        try {
            $caldb = new PDO('sqlite:' . Config::get(Config::CALIBRE_DB));
            $caldb->query("SELECT 1 FROM books LIMIT 1");
        } catch (\PDOException $e) {
            $healthy = false;
            error_log("healthz: calibre db check failed: " . $e->getMessage());
        }

        // Test main database (via ORM/Db)
        try {
            Db::pdo()->query("SELECT 1");
        } catch (\PDOException $e) {
            $healthy = false;
            error_log("healthz: main db check failed: " . $e->getMessage());
        }

        $response = (new Response())
            ->withHeader("Content-Type", "application/json")
            ->withBody(json_encode(["status" => $healthy ? "ok" : "error"]));

        if (!$healthy) {
            $response = $response->withStatus(503);
        }

        return $response;
    }
}
