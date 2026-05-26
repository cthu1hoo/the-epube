<?php

class Router
{
    /** @var array<string, RequestHandlerInterface> */
    private array $routes = [];

    /** @var MiddlewareInterface[] */
    private array $middleware = [];

    public function addRoute(string $op, RequestHandlerInterface $handler): void
    {
        $this->routes[$op] = $handler;
    }

    public function addMiddleware(MiddlewareInterface $middleware): void
    {
        $this->middleware[] = $middleware;
    }

    public function dispatch(string $op): Response
    {
        $handler = $this->routes[$op] ?? null;

        if (!$handler) {
            $response = (new Response())
                ->withStatus(404)
                ->withBody("Method not found.");
            $response->send();
            exit;
        }

        // Check auth for handlers that require it
        if ($handler instanceof AuthRequired && empty($_SESSION["owner"])) {
            $response = (new Response())
                ->withStatus(401)
                ->withBody("Unauthorized");
            $response->send();
            exit;
        }

        $pipe = $handler->handle(...);

        // wrap middleware in reverse order (last added = outermost)
        foreach (array_reverse($this->middleware) as $mw) {
            $previous = $pipe;
            $pipe = fn(Request $r) => $mw->process($r, $previous);
        }

        $request = new Request();
        $request = $request->withAttribute('op', $op);

        $response = $pipe($request);
        $response->send();
        exit;
    }
}
