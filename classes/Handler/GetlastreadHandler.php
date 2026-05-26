<?php

namespace Handler;

use AuthRequired;
use ORM;
use Request;
use RequestHandlerInterface;
use Response;

class GetlastreadHandler implements RequestHandlerInterface, AuthRequired
{
    public function handle(Request $request): Response
    {
        $bookid = (int) $request->getAttribute('id');
        $owner = $_SESSION["owner"] ?? "";

        if ($bookid) {
            $book = ORM::for_table('epube_books')
                ->where('bookid', $bookid)
                ->where('owner', $owner)
                ->find_one();

            if ($book) {
                return (new Response())->withBody(json_encode([
                    "page" => (int)$book->lastread,
                    "cfi" => $book->lastcfi,
                    "total" => 100,
                    "timestamp" => (int)$book->lastts
                ]));
            }
        }

        return (new Response())
            ->withStatus(404)
            ->withBody("Not found.");
    }
}
