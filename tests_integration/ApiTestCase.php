<?php
use PHPUnit\Framework\TestCase;

abstract class ApiTestCase extends TestCase {
	protected string $apiUrl;

	protected function setUp(): void
	{
		$this->apiUrl = getenv('API_URL') ?: 'http://localhost:9080/backend.php';
	}

	protected function tearDown(): void {

	}

	/**
	 * Extract the epube_csrf_token cookie value from a cookie jar file.
	 */
	private function extractCsrfToken(?string $cookieFile): ?string
	{
		if (!$cookieFile || !file_exists($cookieFile)) {
			return null;
		}

		$content = file_get_contents($cookieFile);

		// localhost      FALSE   /       FALSE   1782498271      epube_csrf_token        xyztest123
		$lines = explode("\n", $content);
		foreach ($lines as $line) {
			$parts = explode("\t", $line);

			if (isset($parts[5]) && $parts[5] === 'epube_csrf_token') {
				return $parts[6] ?? null;
			}
		}
		return null;
	}

	/**
	 * Make an HTTP POST request and return [status_code, decoded_body].
	 * Automatically includes the epube_csrf_token cookie as a POST parameter.
	 * @param array<string, string> $data
	 * @return array<int, mixed>
	 */
	protected function post(string $endpoint, array $data, ?string $cookieFile = null): array
	{
		// Include CSRF token from cookie in POST body if available
		$csrfToken = $this->extractCsrfToken($cookieFile);

		if ($csrfToken !== null) {
			$data['csrf_token'] = $csrfToken;
		}

		$ch = curl_init($endpoint);
		curl_setopt_array($ch, [
			CURLOPT_RETURNTRANSFER => true,
			CURLOPT_POST           => true,
			CURLOPT_POSTFIELDS     => http_build_query($data),
			CURLOPT_TIMEOUT        => 10,
			CURLOPT_CONNECTTIMEOUT => 5,
			CURLOPT_COOKIEFILE     => $cookieFile ?? '',
			CURLOPT_COOKIEJAR      => $cookieFile ?? '',
		]);
		$body    = curl_exec($ch);
		$status  = curl_getinfo($ch, CURLINFO_HTTP_CODE);
		$errno   = curl_errno($ch);
		$error   = curl_error($ch);
		curl_close($ch);

		if ($errno) {
			$this->fail("cURL error ($errno): $error");
		}

		/** @var array<string, mixed>|null $decoded */
		$decoded = json_decode($body, true);
		return [$status, $decoded ?? []];
	}
}
