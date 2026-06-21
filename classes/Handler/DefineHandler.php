<?php

namespace Handler;

use AuthRequired;
use Config;
use Request;
use RequestHandlerInterface;
use Response;

class DefineHandler implements RequestHandlerInterface, AuthRequired
{
    /** @return array<string> */
    private function parseDictReply(string $reply): array
    {
        $tmp = [];

        foreach (explode("\n", $reply) as $line) {
            list($code, $message) = explode(" ", $line, 2);

            if (!$code && $message) {
                array_push($tmp, $message);
            }
        }

        return $tmp;
    }

    public function handle(Request $request): Response
    {
        if (!Config::get(Config::DICT_SERVER)) {
            return (new Response())->withBody(json_encode(["result" => ["Dictionary lookups are disabled."]]));
        }

        $word = strip_tags(str_replace("­", "", $request->getString('word')));
        $origWord = $word;
        $result = [];

        for ($i = 0; $i < 3; $i++) {
            $ch = curl_init();
            curl_setopt($ch, CURLOPT_URL, sprintf("dict://%s/define:%s", Config::get(Config::DICT_SERVER), $word));
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            $dictReply = curl_exec($ch);

            if ($dictReply) {
                $retParsed = $this->parseDictReply($dictReply);

                if (count($retParsed) > 0) {
                    array_push($result, "<strong>" . htmlspecialchars($word, ENT_QUOTES, 'UTF-8') . "</strong>");
                    $result = array_merge($result, $retParsed);
                    break;
                } else {
                    $word = mb_substr($word, 0, mb_strlen($word) - 1);
                }
            } else {
                $curlErr = curl_error($ch);
                if ($curlErr) {
                    user_error("dictd define lookup failed for '$word': $curlErr", E_USER_WARNING);
                }
                array_push($result, "Dictionary lookup failed. Please try again later.");
            }

            curl_close($ch);
        }

        if (count($result) == 0) {
            array_push($result, "No results for: <b>" . htmlspecialchars($origWord, ENT_QUOTES, 'UTF-8') . "</b>");
        }

        return (new Response())->withBody(json_encode(["result" => $result]));
    }
}
