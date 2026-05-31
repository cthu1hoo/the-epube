<?php

namespace Handler;

use AuthRequired;
use ORM;
use Request;
use RequestHandlerInterface;
use Response;

class PaginationHandler implements RequestHandlerInterface, AuthRequired
{
    private function handleGet(int $bookid): Response
    {
        if ($bookid) {
            $pag = ORM::for_table('epube_pagination')
                ->where('bookid', $bookid)
                ->find_one();

            if ($pag) {
                return (new Response())->withBody($pag->pagination);
            }
        }

        return (new Response())
            ->withStatus(404)
            ->withBody(json_encode(["error" => "File not found."]));
    }

    private function handleStore(int $bookid, ?string $payload): Response
    {
        if ($bookid && $payload) {
            $pag = ORM::for_table('epube_pagination')
                ->where('bookid', $bookid)
                ->find_one();

            if (!$pag) {
                $pag = ORM::for_table('epube_pagination')->create();
                $pag->bookid = $bookid;
            }

            $pag->pagination = $payload;
            $pag->total_pages = 100;
            $pag->save();
        }

        return new Response();
    }

    private function handleDelete(int $bookid): Response
    {
        if ($bookid) {
            $pag = ORM::for_table('epube_pagination')
                ->where('bookid', $bookid)
                ->find_one();

            if ($pag) {
                $pag->delete();
                return new Response();
            }
        }

        return (new Response())
            ->withStatus(404)
            ->withBody(json_encode(["error" => "Not found."]));
    }

    public function handle(Request $request): Response
    {
        $subOp = $request->getAttribute('op', '');
        $bookid = (int) $request->getAttribute('id');

        return match ($subOp) {
            'getpagination'   => $this->handleGet($bookid),
            'storepagination' => $this->handleStore($bookid, $request->getAttribute('payload')),
            'deletepagination' => $this->handleDelete($bookid),
            default           => (new Response())->withStatus(404)->withBody(json_encode(["error" => "Not found."])),
        };
    }
}
