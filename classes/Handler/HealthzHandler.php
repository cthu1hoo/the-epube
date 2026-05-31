<?php

namespace Handler;

use Config;
use Db;
use PDO;
use Request;
use RequestHandlerInterface;
use Response;

class HealthzHandler implements RequestHandlerInterface
{
    public function handle(Request $request): Response
    {
        $status = "ok";
        $errors = [];

        // Test Calibre SQLite database
        try {
            $caldb = new PDO('sqlite:' . Config::get(Config::CALIBRE_DB));
            $caldb->query("SELECT 1 FROM books LIMIT 1");
        } catch (\PDOException $e) {
            $status = "degraded";
            $errors["calibre_db"] = "Connection failed: " . $e->getMessage();
        }

        // Test main database (via ORM/Db)
        try {
            Db::pdo()->query("SELECT 1");
        } catch (\PDOException $e) {
            $status = "degraded";
            $errors["main_db"] = "Connection failed: " . $e->getMessage();
        }

        $response = (new Response())
            ->withHeader("Content-Type", "application/json")
            ->withBody(json_encode([
                "status" => $status,
                "errors" => $errors,
            ]));

        if ($status === "degraded") {
            $response = $response->withStatus(503);
        }

        return $response;
    }
}
