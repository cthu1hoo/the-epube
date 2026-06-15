<?php

namespace Handler;

use Config;
use Jumbojett\OpenIDConnectClient;
use ORM;
use Request;
use RequestHandlerInterface;
use Response;

class LoginHandler implements RequestHandlerInterface
{
    /** @return array<string, string>|null */
    private function doLocalLogin(string $username, string $password): ?array
    {
        $pass_hash = 'SHA256:' . hash('sha256', "$username:" . $password);

        $user = ORM::for_table('epube_users')
            ->where('username', $username)
            ->where('pass', $pass_hash)
            ->find_one();

        if (!$user) {
            return null;
        }

        if (session_status() != PHP_SESSION_ACTIVE) {
            session_start();
        }

        session_regenerate_id(true);

        $_SESSION["owner"] = $username;
        $_SESSION["pass_hash"] = sha1($user->pass);
        $_SESSION["csrf_token"] = bin2hex(random_bytes(16));

        setcookie("epube_csrf_token", $_SESSION["csrf_token"], time() + Config::get(Config::SESSION_LIFETIME),
            "/", "", Config::is_server_https());

        return ["result" => "ok", "user" => $username, "csrf_token" => $_SESSION["csrf_token"]];
    }

    private function doOidcLogin(): void
    {
        $oidc = new OpenIDConnectClient(
            Config::get(Config::OIDC_URL),
            Config::get(Config::OIDC_CLIENT_ID),
            Config::get(Config::OIDC_CLIENT_SECRET)
        );

        $oidc->setRedirectURL(Config::get_self_url() . "/backend.php?op=oidc-login-callback");
        $oidc->addScope(['openid', 'profile', 'email']);
        $oidc->authenticate();
    }

    /** @return array<string, string> */
    private function handleOidcCallback(): array
    {
        $oidc = new OpenIDConnectClient(
            Config::get(Config::OIDC_URL),
            Config::get(Config::OIDC_CLIENT_ID),
            Config::get(Config::OIDC_CLIENT_SECRET)
        );

        $oidc->setRedirectURL(Config::get_self_url() . "/backend.php?op=oidc-login-callback");
        $oidc->addScope(['openid', 'profile', 'email']);

        try {
            $oidc->authenticate();

            $username = trim(mb_strtolower($oidc->requestUserInfo("preferred_username")));

            if (!$username) {
                return ["error" => "No username received from OIDC provider."];
            }

            $user = ORM::for_table('epube_users')
                ->where('username', $username)
                ->find_one();

            if (!$user) {
                return ["error" => "User not found: $username"];
            }

            if (session_status() != PHP_SESSION_ACTIVE) {
                session_start();
            }

            session_regenerate_id(true);

            $_SESSION["access_token"] = $oidc->getAccessToken();
            $_SESSION["access_token_last_check"] = time();
            $_SESSION["owner"] = $username;
            $_SESSION["pass_hash"] = sha1($user->pass);
            $_SESSION["csrf_token"] = bin2hex(random_bytes(16));

            setcookie("epube_csrf_token", $_SESSION["csrf_token"], time() + Config::get(Config::SESSION_LIFETIME),
                "/", "", Config::is_server_https());

            return ["result" => "ok", "user" => $username, "csrf_token" => $_SESSION["csrf_token"]];

        } catch (\Exception $e) {
            return ["error" => "OIDC Error: " . $e->getMessage()];
        }
    }

    public function handle(Request $request): Response
    {
        $op = $request->getAttribute('op', '');

        // Redirect to OIDC provider
        if ($op === "perform-oidc-login") {
            if (empty(Config::get(Config::OIDC_URL))) {
                return (new Response())
                    ->withStatus(400)
                    ->withBody(json_encode(["error" => "OIDC is not configured."]));
            }

            $this->doOidcLogin();

            // unreachable - authenticate() redirects
            return new Response();
        }

        // OIDC callback
        if ($op === "oidc-login-callback") {
            if (empty(Config::get(Config::OIDC_URL))) {
                return (new Response())
                    ->withStatus(400)
                    ->withBody(json_encode(["error" => "OIDC is not configured."]));
            }

            $result = $this->handleOidcCallback();

            if (isset($result["error"])) {
                // Logout any partial session state
                if (function_exists('logout_user')) {
                    logout_user();
                }
                return (new Response())
                    ->withStatus(401)
                    ->withBody(json_encode($result));
            }

            return (new Response())
                ->withHeader("Location", Config::get_self_url() . "/index.html")
                ->withBody(json_encode($result));
        }

        // Local username/password login
        if ($op === "perform-login") {
            $username = trim(mb_strtolower($request->getAttribute('user', '')));
            $password = $request->getAttribute('password', '');

            if (!$username || !$password) {
                return (new Response())
                    ->withStatus(400)
                    ->withBody(json_encode(["error" => "Username and password are required."]));
            }

            $result = $this->doLocalLogin($username, $password);

            if (!$result) {
                return (new Response())
                    ->withStatus(401)
                    ->withBody(json_encode(["error" => "Incorrect username or password."]));
            }

            return (new Response())
                ->withBody(json_encode($result));
        }

        return (new Response())
            ->withStatus(404)
            ->withBody(json_encode(["error" => "Not found."]));
    }
}
