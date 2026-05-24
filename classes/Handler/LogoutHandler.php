<?php

namespace Handler;

use function logout_user;
use Request;
use RequestHandlerInterface;
use Response;

class LogoutHandler implements RequestHandlerInterface
{
    public function handle(Request $request): Response
    {
        logout_user();
        return (new Response())->withBody(json_encode(["result" => "OK"]));
    }
}
