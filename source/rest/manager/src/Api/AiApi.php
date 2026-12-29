<?php
/* AiApi.php
 *
 * Copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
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

namespace OpenAPIServer\Api;

use OpenAPIServer\AiImport;
use OpenAPIServer\Helper;
use Psr\Container\ContainerInterface;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Exception;

class AiApi extends AbstractAiApi
{
    private $apiConfig;
    private $hiddenFile;

    public function __construct(ContainerInterface $container = null)
    {
        parent::__construct($container);
        $this->apiConfig = include getcwd() . "/src/config.php";
        $this->hiddenFile = $this->apiConfig->configDir . "/hidden.php";
    }

    /*
    ***********************************************
      HIDDEN CONFIG
    ***********************************************
    */

    private function readHidden(): array
    {
        $hidden = [];
        if (is_file($this->hiddenFile)) {
            include $this->hiddenFile;
        }
        return is_array($hidden) ? $hidden : [];
    }

    private function writeHidden(array $hidden): void
    {
        $out =
            '<?php
// File for configurations that shouldn\'t be shared with the user
$data = ' .
            var_export(json_encode($hidden, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), true) .
            ';
try {
  $hidden = json_decode($data, true, 512, JSON_THROW_ON_ERROR);
} catch (JsonException $e) {
  $hidden = ["error" => $e->getMessage(), "data" => $data];
}
';
        if (file_put_contents($this->hiddenFile, $out) === false && !is_writeable($this->hiddenFile)) {
            throw new Exception("Configuration file is not writeable", 403);
        }
    }

    private function getSettings(): array
    {
        $hidden = $this->readHidden();
        $ai = $hidden['ai'] ?? [];
        return is_array($ai) ? $ai : [];
    }

    private function asBool($value): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        return strtolower((string) $value) === 'true' || (string) $value === '1';
    }

    private function settingsEnabled(array $settings): bool
    {
        return $this->asBool($settings['enabled'] ?? false)
            && !empty($settings['uri'])
            && !empty($settings['key'])
            && !empty($settings['model']);
    }

    private function statusPayload(array $settings): array
    {
        return [
            'enabled' => $this->asBool($settings['enabled'] ?? false),
            'configured' => $this->settingsEnabled($settings),
            'uri' => $settings['uri'] ?? null,
            'model' => $settings['model'] ?? null,
            'capabilities' => $settings['capabilities'] ?? null
        ];
    }

    /*
    ***********************************************
      HTTP HELPERS
    ***********************************************
    */

    private function getBodyArray(ServerRequestInterface $request): array
    {
        $body = $request->getParsedBody();
        if (is_array($body)) {
            return $body;
        }
        $raw = (string) $request->getBody();
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }

    private function isAllowedUri($uri): bool
    {
        if (!is_string($uri) || $uri === '') {
            return false;
        }
        if (!filter_var($uri, FILTER_VALIDATE_URL)) {
            return false;
        }
        $scheme = strtolower((string) parse_url($uri, PHP_URL_SCHEME));
        return $scheme === 'http' || $scheme === 'https';
    }

    private function endpointUrl(string $base, string $path): string
    {
        $base = rtrim($base, '/');
        $base = preg_replace('~/(chat/completions|models)$~', '', $base);
        return $base . $path;
    }

    private function buildHeaders(array $settings, string $key, bool $stream = false): array
    {
        $headers = ['Content-Type: application/json', 'Authorization: Bearer ' . $key];
        if ($stream) {
            $headers[] = 'Accept: text/event-stream';
        }
        if (!empty($settings['headers']) && is_array($settings['headers'])) {
            foreach ($settings['headers'] as $header) {
                if (is_string($header) && trim($header) !== '') {
                    $headers[] = $header;
                }
            }
        }
        return $headers;
    }

    /**
     * Build a PHP stream context for an HTTP(s) request. PHP's stream wrapper resolves hosts synchronously and has no
     * dependency on libcurl, which avoids the threaded-resolver problems of curl on restricted server setups.
     *
     * @param string $method
     * @param array $headers
     * @param string|null $body
     * @param bool $selfsigned
     * @param int $timeout
     * @return resource
     */
    private function createStreamContext(string $method, array $headers, ?string $body, bool $selfsigned, int $timeout)
    {
        $http = [
            'method' => $method,
            'header' => implode("\r\n", $headers),
            'timeout' => $timeout,
            'follow_location' => 0,
            'ignore_errors' => true,
            'protocol_version' => 1.1
        ];
        if ($body !== null) {
            $http['content'] = $body;
        }
        $ssl = [
            'verify_peer' => !$selfsigned,
            'verify_peer_name' => !$selfsigned,
            'allow_self_signed' => $selfsigned
        ];
        return stream_context_create(['http' => $http, 'ssl' => $ssl]);
    }

    private function parseResponseHeaders(array $rawHeaders): array
    {
        $status = 0;
        $contentType = '';
        foreach ($rawHeaders as $header) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $header, $match)) {
                $status = (int) $match[1];
            } elseif (stripos($header, 'content-type:') === 0) {
                $contentType = trim(substr($header, 13));
            }
        }
        return ['status' => $status, 'contentType' => $contentType];
    }

    private function httpRequest(
        string $method,
        string $url,
        array $headers,
        ?string $body,
        bool $selfsigned,
        int $timeout = 120
    ): array {
        $context = $this->createStreamContext($method, $headers, $body, $selfsigned, $timeout);
        $result = @file_get_contents($url, false, $context);
        // $http_response_header is populated by PHP in the local scope after the HTTP request
        $parsed = $this->parseResponseHeaders($http_response_header ?? []);
        if ($result === false) {
            $last = error_get_last();
            $error = $last && !empty($last['message']) ? $last['message'] : 'HTTP request failed';
            return ['status' => $parsed['status'], 'body' => '', 'error' => $error, 'contentType' => $parsed['contentType']];
        }
        return ['status' => $parsed['status'], 'body' => $result, 'error' => '', 'contentType' => $parsed['contentType']];
    }

    private function errorResponse(ResponseInterface $response, string $message, int $status): ResponseInterface
    {
        return Helper::withJson($response, ['message' => $message], $status);
    }

    private function upstreamError(ResponseInterface $response, array $result): ResponseInterface
    {
        if ($result['error'] !== '') {
            return $this->errorResponse($response, 'Upstream request failed: ' . $result['error'], 502);
        }
        $message = 'Upstream returned status ' . $result['status'];
        $decoded = json_decode($result['body'], true);
        if (is_array($decoded) && isset($decoded['error']['message'])) {
            $message = (string) $decoded['error']['message'];
        }
        return $this->errorResponse($response, $message, 502);
    }

    /*
    ***********************************************
      ENDPOINTS
    ***********************************************
    */

    public function getAiStatus(ServerRequestInterface $request, ResponseInterface $response, array $args)
    {
        return Helper::withJson($response, $this->statusPayload($this->getSettings()));
    }

    public function getAiModels(ServerRequestInterface $request, ResponseInterface $response, array $args)
    {
        $body = $this->getBodyArray($request);
        $settings = $this->getSettings();
        $uri = $body['uri'] ?? ($settings['uri'] ?? '');
        $key = $body['key'] ?? ($settings['key'] ?? '');
        $selfsigned = $this->asBool($body['selfsigned'] ?? ($settings['selfsigned'] ?? false));
        if (!$this->isAllowedUri($uri) || $key === '') {
            return $this->errorResponse($response, 'Endpoint URI and API key are required.', 400);
        }
        $result = $this->httpRequest(
            'GET',
            $this->endpointUrl($uri, '/models'),
            $this->buildHeaders($settings, $key),
            null,
            $selfsigned,
            30
        );
        if ($result['error'] !== '' || $result['status'] >= 400) {
            return $this->upstreamError($response, $result);
        }
        $decoded = json_decode($result['body'], true);
        $list = $decoded['data'] ?? $decoded;
        if (!is_array($list)) {
            return $this->errorResponse($response, 'The endpoint returned an unexpected response.', 502);
        }
        $models = [];
        foreach ($list as $model) {
            if (is_array($model) && isset($model['id'])) {
                $models[] = $model;
            } elseif (is_string($model)) {
                $models[] = ['id' => $model];
            }
        }
        return Helper::withJson($response, $models);
    }

    public function probeAiModel(ServerRequestInterface $request, ResponseInterface $response, array $args)
    {
        $body = $this->getBodyArray($request);
        $settings = $this->getSettings();
        $uri = $body['uri'] ?? ($settings['uri'] ?? '');
        $key = $body['key'] ?? ($settings['key'] ?? '');
        $model = $body['model'] ?? ($settings['model'] ?? '');
        $selfsigned = $this->asBool($body['selfsigned'] ?? ($settings['selfsigned'] ?? false));
        if (!$this->isAllowedUri($uri) || $key === '' || $model === '') {
            return $this->errorResponse($response, 'Endpoint URI, API key and model are required.', 400);
        }
        $url = $this->endpointUrl($uri, '/chat/completions');
        $headers = $this->buildHeaders($settings, $key);

        // tools probe: some OpenAI-compatible endpoints reject the object form of tool_choice or only follow an
        // explicit "required", so try a few variants before concluding that tool calling is unsupported. The token
        // budget must be large enough for reasoning models to emit the tool call.
        $toolBase = [
            'model' => $model,
            'messages' => [
                ['role' => 'system', 'content' => 'You are a tool caller. Always call the ping tool with value "ok", never answer with text.'],
                ['role' => 'user', 'content' => 'Call the ping tool now.']
            ],
            'tools' => [[
                'type' => 'function',
                'function' => [
                    'name' => 'ping',
                    'description' => 'Ping test tool',
                    'parameters' => [
                        'type' => 'object',
                        'properties' => ['value' => ['type' => 'string', 'description' => 'Any text']],
                        'required' => ['value'],
                        'additionalProperties' => false
                    ]
                ]
            ]],
            'max_tokens' => 256,
            'stream' => false
        ];
        $toolVariants = [
            $toolBase + ['tool_choice' => ['type' => 'function', 'function' => ['name' => 'ping']]],
            $toolBase + ['tool_choice' => 'required'],
            $toolBase
        ];
        $tools = false;
        $toolStatus = 0;
        $toolError = '';
        foreach ($toolVariants as $variant) {
            $toolResult = $this->httpRequest('POST', $url, $headers, json_encode($variant), $selfsigned, 30);
            $toolStatus = $toolResult['status'];
            if ($toolResult['error'] !== '') {
                $toolError = $toolResult['error'];
                continue;
            }
            if ($toolResult['status'] >= 400) {
                $toolError = substr($toolResult['body'], 0, 300);
                continue;
            }
            $decoded = json_decode($toolResult['body'], true);
            $choice = $decoded['choices'][0] ?? null;
            if (is_array($choice)) {
                $message = $choice['message'] ?? null;
                $tools = (is_array($message) && (!empty($message['tool_calls']) || !empty($message['function_call'])))
                    || (($choice['finish_reason'] ?? '') === 'tool_calls');
            }
            if (!$tools) {
                $tools = str_contains($toolResult['body'], '"tool_calls"');
            }
            if ($tools) {
                $toolError = '';
                break;
            }
            $toolError = 'Model answered without a tool call.';
        }

        // streaming probe
        $streamPayload = json_encode([
            'model' => $model,
            'messages' => [['role' => 'user', 'content' => 'Hi']],
            'max_tokens' => 16,
            'stream' => true
        ]);
        $streamResult = $this->httpRequest('POST', $url, $headers, $streamPayload, $selfsigned, 30);
        $streaming = $streamResult['error'] === ''
            && $streamResult['status'] < 400
            && (stripos($streamResult['contentType'], 'event-stream') !== false
                || str_contains($streamResult['body'], 'data:')
                || str_contains($streamResult['body'], 'choices'));

        // vision probe (1x1 PNG)
        $visionPayload = json_encode([
            'model' => $model,
            'messages' => [[
                'role' => 'user',
                'content' => [
                    ['type' => 'text', 'text' => 'What color is this pixel?'],
                    ['type' => 'image_url', 'image_url' => [
                        'url' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII='
                    ]]
                ]
            ]],
            'max_tokens' => 16,
            'stream' => false
        ]);
        $visionResult = $this->httpRequest('POST', $url, $headers, $visionPayload, $selfsigned, 30);
        $vision = $visionResult['error'] === '' && $visionResult['status'] < 400;

        if ($toolError !== '' && $streamResult['error'] !== '' && $visionResult['error'] !== '') {
            return $this->upstreamError($response, $visionResult);
        }
        return Helper::withJson($response, [
            'model' => $model,
            'tools' => $tools,
            'streaming' => $streaming,
            'vision' => $vision,
            'details' => [
                'toolsStatus' => $toolStatus,
                'toolsError' => $toolError
            ]
        ]);
    }

    public function saveAiSettings(ServerRequestInterface $request, ResponseInterface $response, array $args)
    {
        $body = $this->getBodyArray($request);
        $existing = $this->getSettings();
        $section = [
            'enabled' => $this->asBool($body['enabled'] ?? false) ? 'true' : 'false'
        ];
        foreach (['uri', 'key', 'model', 'maxtokens', 'temperature'] as $key) {
            if (isset($body[$key])) {
                $section[$key] = (string) $body[$key];
            }
        }
        // keep a stored key when the client did not send a new one (the key is never returned to the browser)
        if (!array_key_exists('key', $body) && !empty($existing['key'])) {
            $section['key'] = $existing['key'];
        }
        if (isset($body['selfsigned'])) {
            $section['selfsigned'] = $this->asBool($body['selfsigned']) ? 'true' : 'false';
        }
        if (!empty($body['headers']) && is_array($body['headers'])) {
            $section['headers'] = array_values(array_map('strval', $body['headers']));
        }
        if (!empty($body['capabilities']) && is_array($body['capabilities'])) {
            $section['capabilities'] = $body['capabilities'];
        }
        if ($section['enabled'] === 'true') {
            if (empty($section['uri']) || empty($section['key']) || empty($section['model'])) {
                return $this->errorResponse($response, 'Endpoint URI, API key and model are required to enable the assistant.', 400);
            }
        }
        if (!empty($section['uri']) && !$this->isAllowedUri($section['uri'])) {
            return $this->errorResponse($response, 'The endpoint URI must be an http(s) URL.', 400);
        }
        try {
            $hidden = $this->readHidden();
            $hidden['ai'] = $section;
            $this->writeHidden($hidden);
        } catch (Exception $e) {
            return $this->errorResponse($response, $e->getMessage(), $e->getCode() ?: 500);
        }
        return Helper::withJson($response, $this->statusPayload($section));
    }

    public function chatWithAi(ServerRequestInterface $request, ResponseInterface $response, array $args)
    {
        $settings = $this->getSettings();
        if (!$this->settingsEnabled($settings)) {
            return $this->errorResponse($response, 'The AI assistant is disabled or not configured.', 403);
        }
        $body = $this->getBodyArray($request);
        if (empty($body['messages']) || !is_array($body['messages'])) {
            return $this->errorResponse($response, 'The request must contain a messages array.', 400);
        }
        $stream = $this->asBool($body['stream'] ?? false);
        $payload = [
            'model' => $settings['model'],
            'messages' => $body['messages']
        ];
        if (!empty($body['tools'])) {
            $payload['tools'] = $body['tools'];
        }
        if (!empty($body['tool_choice'])) {
            $payload['tool_choice'] = $body['tool_choice'];
        }
        if (isset($body['max_tokens'])) {
            $payload['max_tokens'] = (int) $body['max_tokens'];
        } elseif (!empty($settings['maxtokens'])) {
            $payload['max_tokens'] = (int) $settings['maxtokens'];
        }
        if (isset($body['temperature'])) {
            $payload['temperature'] = (float) $body['temperature'];
        } elseif (isset($settings['temperature']) && $settings['temperature'] !== '') {
            $payload['temperature'] = (float) $settings['temperature'];
        }
        $payload['stream'] = $stream;

        $url = $this->endpointUrl($settings['uri'], '/chat/completions');
        $headers = $this->buildHeaders($settings, $settings['key'], $stream);
        $json = json_encode($payload);
        $selfsigned = $this->asBool($settings['selfsigned'] ?? false);

        if (!$stream) {
            $result = $this->httpRequest('POST', $url, $headers, $json, $selfsigned, 180);
            if ($result['error'] !== '' || $result['status'] >= 400) {
                return $this->upstreamError($response, $result);
            }
            $response->getBody()->write($result['body']);
            return $response->withHeader('Content-Type', 'application/json')->withStatus($result['status']);
        }
        return $this->streamChat($response, $url, $headers, $json, $selfsigned);
    }

    private function streamChat(ResponseInterface $response, string $url, array $headers, string $json, bool $selfsigned)
    {
        // Under a web SAPI stream directly to the client; under CLI/tests buffer the response.
        $direct = PHP_SAPI !== 'cli' && PHP_SAPI !== 'phpdbg' && !headers_sent();
        $context = $this->createStreamContext('POST', $headers, $json, $selfsigned, 300);
        $fp = @fopen($url, 'r', false, $context);
        if ($fp === false) {
            $last = error_get_last();
            $error = $last && !empty($last['message']) ? $last['message'] : 'HTTP request failed';
            return $this->upstreamError($response, ['error' => $error, 'status' => 0, 'body' => '']);
        }
        $parsed = $this->parseResponseHeaders($http_response_header ?? []);
        if ($parsed['status'] >= 400) {
            $body = stream_get_contents($fp);
            fclose($fp);
            return $this->upstreamError($response, ['error' => '', 'status' => $parsed['status'], 'body' => $body]);
        }
        $contentType = stripos($parsed['contentType'], 'event-stream') !== false
            ? $parsed['contentType']
            : 'application/json';
        if ($direct) {
            @ob_end_clean();
            header('Content-Type: ' . $contentType);
            if (stripos($contentType, 'event-stream') !== false) {
                header('Cache-Control: no-cache');
                header('X-Accel-Buffering: no');
            }
            while (!feof($fp)) {
                $chunk = fread($fp, 8192);
                if ($chunk === false || $chunk === '') {
                    if (feof($fp)) {
                        break;
                    }
                    usleep(10000);
                    continue;
                }
                echo $chunk;
                @ob_flush();
                flush();
            }
            fclose($fp);
            exit;
        }
        $buffer = stream_get_contents($fp);
        fclose($fp);
        $response->getBody()->write($buffer);
        return $response->withHeader('Content-Type', $contentType)->withStatus($parsed['status']);
    }

    public function importInventory(ServerRequestInterface $request, ResponseInterface $response, array $args)
    {
        $uploaded = $request->getUploadedFiles();
        $file = $uploaded['file'] ?? null;
        $tmpPath = null;
        $filename = 'upload';
        try {
            if ($file !== null && $file->getError() === UPLOAD_ERR_OK) {
                $filename = $file->getClientFilename() ?: 'upload';
                $tmpPath = tempnam(sys_get_temp_dir(), 'cvaiimport');
                $file->moveTo($tmpPath);
            } else {
                $body = $request->getParsedBody();
                $raw = (string) $request->getBody();
                $filename = is_array($body) && !empty($body['filename']) ? (string) $body['filename'] : 'upload.txt';
                if ($raw === '') {
                    return $this->errorResponse($response, 'No file content supplied.', 400);
                }
                $tmpPath = tempnam(sys_get_temp_dir(), 'cvaiimport');
                file_put_contents($tmpPath, $raw);
            }
            $inventory = AiImport::parseFile($tmpPath, $filename);
            return Helper::withJson($response, $inventory);
        } catch (Exception $e) {
            return $this->errorResponse($response, $e->getMessage(), 400);
        } finally {
            if ($tmpPath !== null && is_file($tmpPath)) {
                @unlink($tmpPath);
            }
        }
    }
}
