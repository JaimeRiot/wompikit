<?php

declare(strict_types=1);

/**
 * Router for PHP's built-in server, used exclusively by the test suite.
 * It is never part of the published SDK and never touches the network.
 *
 * Routes:
 *   POST /connect/token           OAuth token (400 when client_id=bad_app)
 *   ANY  /__echo                  echoes method, URI, headers and body
 *   GET  /__status/{code}         answers that status with a JSON error body
 *   GET  /__status/{code}-plain   answers that status with a text/plain body
 *   GET  /__empty                 200 with an empty body
 *   GET  /__slow                  sleeps 2s, then 200 JSON
 *   POST /EnlacePago              canned payment link
 *   anything else                 404 JSON
 */

$uri = (string) parse_url($_SERVER["REQUEST_URI"] ?? "/", PHP_URL_PATH);
$method = strtoupper((string) ($_SERVER["REQUEST_METHOD"] ?? "GET"));
$rawBody = (string) file_get_contents("php://input");

$logFile = getenv("STUB_LOG");
if ($logFile !== false && $logFile !== "") {
    file_put_contents($logFile, json_encode([
        "method" => $method,
        "uri" => $uri,
        "query" => (string) ($_SERVER["QUERY_STRING"] ?? ""),
        "headers" => stubCollectHeaders(),
        "body" => $rawBody,
    ], JSON_UNESCAPED_SLASHES) . PHP_EOL, FILE_APPEND);
}

header("Content-Type: application/json");

if ($uri === "/connect/token" && $method === "POST") {
    parse_str($rawBody, $form);
    if (($form["client_id"] ?? "") === "bad_app") {
        // Wompi answers 400 (not 401) when the client credentials are malformed.
        http_response_code(400);
        echo json_encode(["error" => "invalid_client", "error_description" => "Malformed client credentials"]);
        return;
    }

    echo json_encode([
        "access_token" => "stub-access-token",
        "expires_in" => 3600,
        "token_type" => "Bearer",
    ]);
    return;
}

if ($uri === "/__echo") {
    echo json_encode([
        "method" => $method,
        "uri" => $uri,
        "query" => (string) ($_SERVER["QUERY_STRING"] ?? ""),
        "headers" => stubCollectHeaders(),
        "body" => $rawBody,
        "json" => $rawBody === "" ? null : json_decode($rawBody, true),
    ], JSON_UNESCAPED_SLASHES);
    return;
}

if (preg_match('#^/__status/(\d{3})(-plain)?$#', $uri, $matches) === 1) {
    $code = (int) $matches[1];
    http_response_code($code);
    if (isset($matches[2])) {
        header("Content-Type: text/plain");
        echo "this is not json";
        return;
    }

    echo json_encode(["status" => $code, "mensaje" => "stub error {$code}"]);
    return;
}

if ($uri === "/__empty") {
    return;
}

if ($uri === "/__slow") {
    sleep(2);
    echo json_encode(["ok" => true]);
    return;
}

if ($uri === "/EnlacePago" && $method === "POST") {
    echo json_encode([
        "idEnlace" => "lnk_stub_1",
        "urlEnlace" => "https://s.wompi.sv/stub/lnk_stub_1",
        "estaProductivo" => false,
    ], JSON_UNESCAPED_SLASHES);
    return;
}

http_response_code(404);
echo json_encode(["mensaje" => "stub: no route for {$method} {$uri}"]);

function stubCollectHeaders(): array
{
    $headers = [];
    foreach ($_SERVER as $key => $value) {
        if (str_starts_with($key, "HTTP_")) {
            $headers[strtolower(str_replace("_", "-", substr($key, 5)))] = $value;
        }
    }

    // PHP exposes these two with their canonical names, not as HTTP_*.
    if (isset($_SERVER["CONTENT_TYPE"])) {
        $headers["content-type"] = $_SERVER["CONTENT_TYPE"];
    }
    if (isset($_SERVER["CONTENT_LENGTH"])) {
        $headers["content-length"] = $_SERVER["CONTENT_LENGTH"];
    }

    return $headers;
}
