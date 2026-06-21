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
    const USER_NOT_FOUND = 1;
    const USER_RATE_LIMITED = 2;
    const USER_WRONG_PASSWORD = 3;
    const USER_AUTH_SUCCESS = 4;

    private function isRateLimited(object $user): bool
    {
        // Skip rate limiting during integration tests or schema is older than required
        if (getenv('IS_INTEGRATION_TESTING') || Config::get_schema_version() < 3) {
            return false;
        }

        $windowSeconds = 60;
        $lastAttempt   = $user->last_auth_attempt;

        if ($lastAttempt !== null && is_numeric($lastAttempt) && (int) $lastAttempt > 0) {
            if ((time() - (int) $lastAttempt) < $windowSeconds) {

                // Bump login attempt timestamp
                $user->last_auth_attempt = time();
                $user->save();

                return true;
            }
        }

        return false;
    }

    /**
     * Record a failed authentication attempt for rate limiting purposes.
     */
    private function recordFailedAttempt(object $user): void
    {
        if (Config::get_schema_version() >= 3) {
            $user->last_auth_attempt = time();
            $user->save();
        }
    }

    /** @return array{array{result: string, user: string, csrf_token: string}|null, int} */
    private function doLocalLogin(string $username, string $password): array
    {
        $user = ORM::for_table('epube_users')
            ->where('username', $username)
            ->find_one();

        if (!$user) {
            return [null, self::USER_NOT_FOUND];
        }

        // Check rate limit against the *previous* attempt before updating.
        // This avoids blocking the first attempt in any window.
        if ($this->isRateLimited($user)) {
            return [null, self::USER_RATE_LIMITED];
        }

        // Verify password against stored hash (legacy or modern)
        $legacy = str_starts_with($user->pass, 'SHA256:');
        $valid  = $legacy
            ? hash_equals($user->pass, 'SHA256:' . hash('sha256', "$username:$password"))
            : password_verify($password, $user->pass);

        if (!$valid) {
            $this->recordFailedAttempt($user);
            return [null, self::USER_WRONG_PASSWORD];
        }

        // Upgrade legacy hash to bcrypt
        if ($legacy) {
            $this->upgradePassword($user, $password);
        }

        // Reset last login attempt on successful login
        if (Config::get_schema_version() >= 3) {
            $user->last_auth_attempt = 0;
            $user->save();
        }

        // Set up session
        if (session_status() != PHP_SESSION_ACTIVE) {
            session_start();
        }

        session_regenerate_id(true);

        $_SESSION["owner"] = $username;
        $_SESSION["pass_hash"] = sha1($user->pass);
        $_SESSION["csrf_token"] = bin2hex(random_bytes(16));

        setcookie("epube_csrf_token", $_SESSION["csrf_token"], time() + Config::get(Config::SESSION_LIFETIME),
            "/", "", Config::is_server_https());

        return [["result" => "ok", "user" => $username, "csrf_token" => $_SESSION["csrf_token"]], self::USER_AUTH_SUCCESS];
    }

    /**
     * Upgrade a legacy SHA256 password hash to bcrypt.
     * Called after successful verification — the plaintext password is already known.
     */
    private function upgradePassword(object $user, string $password): void
    {
        $newHash = password_hash($password, PASSWORD_BCRYPT);
        $user->pass = $newHash;
        $user->save();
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
        $op = $request->getString('op', '');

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
            $username = trim(mb_strtolower($request->getString('user', '')));
            $password = $request->getString('password', '');

            if (!$username || !$password) {
                return (new Response())
                    ->withStatus(400)
                    ->withBody(json_encode(["error" => "Username and password are required."]));
            }

            [$result, $status] = $this->doLocalLogin($username, $password);

            if (!$result) {
                if ($status === self::USER_RATE_LIMITED) {
                    return (new Response())
                        ->withStatus(429)
                        ->withBody(json_encode(["error" => "Too many login attempts."]));
                } else {
                    return (new Response())
                        ->withStatus(401)
                        ->withBody(json_encode(["error" => "Incorrect username or password."]));
                }
            }

            return (new Response())
                ->withBody(json_encode($result));
        }

        return (new Response())
            ->withStatus(404)
            ->withBody(json_encode(["error" => "Not found."]));
    }
}
