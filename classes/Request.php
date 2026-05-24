<?php

class Request
{
    private array $serverParams;
    private array $queryParams;
    private array $bodyParams;
    private array $cookies;

    public function __construct()
    {
        $this->serverParams = $_SERVER ?? [];
        $this->queryParams  = $_GET ?? [];
        $this->bodyParams   = $_POST ?? [];
        $this->cookies      = $_COOKIE ?? [];
    }

    public function getServerParams(): array
    {
        return $this->serverParams;
    }

    public function getQueryParams(): array
    {
        return $this->queryParams;
    }

    public function getParsedBody(): array
    {
        return array_merge($this->queryParams, $this->bodyParams);
    }

    public function getCookieParams(): array
    {
        return $this->cookies;
    }

    public function getAttribute(string $name, mixed $default = null): mixed
    {
        return $this->getParsedBody()[$name] ?? $default;
    }

    public function withAttribute(string $name, mixed $value): self
    {
        $clone = clone $this;
        $clone->bodyParams[$name] = $value;
        return $clone;
    }
}
