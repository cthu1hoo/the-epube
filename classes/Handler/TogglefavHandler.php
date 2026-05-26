<?php

namespace Handler;

use AuthRequired;
use ORM;
use Request;
use RequestHandlerInterface;
use Response;

class TogglefavHandler implements RequestHandlerInterface, AuthRequired
{
    public function handle(Request $request): Response
    {
        $bookid = (int) $request->getAttribute('id');
        $owner = $_SESSION["owner"] ?? "";

        $fav = ORM::for_table('epube_favorites')
            ->where('bookid', $bookid)
            ->where('owner', $owner)
            ->find_one();

        if ($fav) {
            $fav->delete();
            $status = 0;
        } else {
            $fav = ORM::for_table('epube_favorites')->create();
            $fav->bookid = $bookid;
            $fav->owner = $owner;
            $fav->save();
            $status = 1;
        }

        return (new Response())->withBody(json_encode(["id" => $bookid, "status" => $status]));
    }
}
