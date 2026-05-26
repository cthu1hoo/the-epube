<?php

namespace Handler;

use AuthRequired;
use ORM;
use Request;
use RequestHandlerInterface;
use Response;

class StorepaginationHandler implements RequestHandlerInterface, AuthRequired
{
    public function handle(Request $request): Response
    {
        $bookid = (int) $request->getAttribute('id');
        $payload = $request->getAttribute('payload');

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
}
