<?php
/*
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

require __DIR__ . "/../vendor/autoload.php";

use OpenAPIServer\Api\AiApi;
use Slim\Psr7\Factory\ServerRequestFactory;
use Slim\Psr7\Factory\StreamFactory;
use Slim\Psr7\Response;

$file = tempnam(sys_get_temp_dir(), "cv-ai-api-test-");
if ($file === false) {
    throw new RuntimeException("Cannot create temporary configuration");
}
unlink($file);

$api = new AiApi();
$hiddenFile = new ReflectionProperty(AiApi::class, "hiddenFile");
$hiddenFile->setAccessible(true);
$hiddenFile->setValue($api, $file);

$factory = new ServerRequestFactory();
$streams = new StreamFactory();
$request = function ($method, $data = null) use ($factory, $streams) {
    $request = $factory->createServerRequest($method, "http://localhost/");
    if ($data !== null) {
        $request = $request
            ->withHeader("Content-Type", "application/json")
            ->withBody($streams->createStream(json_encode($data)));
    }
    return $request;
};
$check = function ($condition, $message) {
    if (!$condition) {
        throw new RuntimeException($message);
    }
};
$json = function ($response) {
    return json_decode((string) $response->getBody(), true, 512, JSON_THROW_ON_ERROR);
};

try {
    $status = $json($api->getAiStatus($request("GET"), new Response(), []));
    $check($status["enabled"] === false && $status["configured"] === false, "AI should be disabled without settings");

    // incomplete settings must not enable the assistant
    $response = $api->saveAiSettings($request("PUT", ["enabled" => true, "uri" => "https://example.org/v1"]), new Response(), []);
    $check($response->getStatusCode() === 400, "Incomplete settings were accepted");

    // save valid settings
    $response = $api->saveAiSettings(
        $request("PUT", [
            "enabled" => true,
            "uri" => "https://example.org/v1",
            "key" => "secret-key",
            "model" => "model-a",
            "capabilities" => ["tools" => true]
        ]),
        new Response(),
        []
    );
    $check($response->getStatusCode() === 200, "Valid settings were rejected");
    $status = $json($api->getAiStatus($request("GET"), new Response(), []));
    $check($status["enabled"] === true && $status["configured"] === true, "Status does not reflect saved settings");
    $check(!str_contains((string) $response->getBody(), "secret-key"), "The key leaked in the status response");
    $check(!str_contains(json_encode($status), "secret-key"), "The key leaked in the status payload");

    // saving again without a key keeps the stored one and never returns it
    $response = $api->saveAiSettings(
        $request("PUT", ["enabled" => true, "uri" => "https://example.org/v2", "model" => "model-b"]),
        new Response(),
        []
    );
    $check($response->getStatusCode() === 200, "Settings without key were rejected");
    $hidden = null;
    include $file;
    $check(($hidden["ai"]["key"] ?? null) === "secret-key", "Stored key was lost");
    $check(($hidden["ai"]["model"] ?? null) === "model-b", "Model was not updated");
    $check(($hidden["ai"]["enabled"] ?? null) === "true", "Enabled flag was not stored as string");

    // disabled assistant rejects chat requests
    $api->saveAiSettings($request("PUT", ["enabled" => false]), new Response(), []);
    $response = $api->chatWithAi($request("POST", ["messages" => []]), new Response(), []);
    $check($response->getStatusCode() === 403, "Disabled assistant accepted a chat request");

    // enabled assistant requires messages
    $api->saveAiSettings(
        $request("PUT", [
            "enabled" => true,
            "uri" => "https://example.org/v1",
            "key" => "secret-key",
            "model" => "model-a"
        ]),
        new Response(),
        []
    );
    $response = $api->chatWithAi($request("POST", []), new Response(), []);
    $check($response->getStatusCode() === 400, "Chat request without messages was accepted");

    // only http(s) endpoints are allowed
    foreach (["ftp://example.org", "file:///etc/passwd", "not a url"] as $uri) {
        $response = $api->getAiModels($request("POST", ["uri" => $uri, "key" => "k"]), new Response(), []);
        $check($response->getStatusCode() === 400, "Unsupported endpoint URI was accepted: " . $uri);
    }

    // without stored credentials an API key is required
    @unlink($file);
    $response = $api->getAiModels($request("POST", ["uri" => "https://example.org/v1"]), new Response(), []);
    $check($response->getStatusCode() === 400, "Missing API key was accepted");
} finally {
    @unlink($file);
}

$endpointUrl = new ReflectionMethod(AiApi::class, "endpointUrl");
$endpointUrl->setAccessible(true);
$check($endpointUrl->invoke($api, "https://example.org/v1/", "/models") === "https://example.org/v1/models", "Models URL wrong");
$check(
    $endpointUrl->invoke($api, "https://example.org/v1/chat/completions", "/chat/completions")
        === "https://example.org/v1/chat/completions",
    "Chat URL wrong"
);
$buildHeaders = new ReflectionMethod(AiApi::class, "buildHeaders");
$buildHeaders->setAccessible(true);
$headers = $buildHeaders->invoke($api, ["headers" => ["X-Test: yes"]], "abc", true);
$check(in_array("Authorization: Bearer abc", $headers, true), "Bearer header missing");
$check(in_array("X-Test: yes", $headers, true), "Custom header missing");
$check(in_array("Accept: text/event-stream", $headers, true), "Streaming accept header missing");

echo "AI API tests passed\n";
