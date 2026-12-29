<?php
/* AiImport.php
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

namespace OpenAPIServer;

/**
 * Converts ETS/KNX, openHAB and Home Assistant exports into the normalized
 * inventory described by resource/manager/ai/inventory.schema.json.
 */
class AiImport
{
    private const STATUS_PATTERN = '/\b(status|r(ü|ue)ckmeldung|feedback|rm|state|istwert|ist)\b/i';

    private static function emptyInventory(string $kind, string $label, array $warnings = []): array
    {
        return [
            'sources' => [['kind' => $kind, 'label' => $label, 'warnings' => $warnings]],
            'floors' => [],
            'rooms' => [],
            'devices' => [],
            'capabilities' => [],
            'actions' => [],
            'warnings' => $warnings
        ];
    }

    public static function parseFile(string $path, string $filename): array
    {
        $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        if ($ext === 'knxproj') {
            return self::parseKnxProj($path);
        }
        $content = (string) @file_get_contents($path);
        if ($content === '') {
            return self::emptyInventory('manual', $filename, ['The uploaded file is empty.']);
        }
        if ($ext === 'xml' || str_starts_with(ltrim($content), '<')) {
            return self::parseEtsXml($content, $ext === 'xml' ? 'ets-xml' : 'ets-xml', $filename);
        }
        if ($ext === 'csv') {
            return self::parseEtsCsv($content, $filename);
        }
        if ($ext === 'items') {
            return self::parseOpenHabItems($content, $filename);
        }
        if ($ext === 'json' || str_starts_with(ltrim($content), '{') || str_starts_with(ltrim($content), '[')) {
            return self::parseJson($content, $filename);
        }
        if ($ext === 'yaml' || $ext === 'yml') {
            return self::emptyInventory(
                'homeassistant-yaml',
                $filename,
                ['YAML import is not supported by the server. Export JSON or a .items file instead.']
            );
        }
        if (preg_match('/^\s*(Switch|Dimmer|Number|String|Rollershutter|Contact|DateTime|Player|Group)\s+\S+/m', $content)) {
            return self::parseOpenHabItems($content, $filename);
        }
        return self::emptyInventory(
            'manual',
            $filename,
            ['Could not detect the export format. Supported: ETS (.knxproj, .xml, .csv), openHAB (.items, .json), Home Assistant (.json).']
        );
    }

    private static function parseKnxProj(string $path): array
    {
        $base = tempnam(sys_get_temp_dir(), 'cvknxproj');
        $zipPath = $base . '.zip';
        if ($base === false || !@copy($path, $zipPath)) {
            return self::emptyInventory('knxproj', 'ETS .knxproj', ['The archive could not be read.']);
        }
        $inventory = null;
        try {
            $phar = new \PharData($zipPath);
            $candidates = [];
            $iterator = new \RecursiveIteratorIterator($phar);
            foreach ($iterator as $file) {
                if (preg_match('~(^|/)0\.xml$~i', $file->getPathname())) {
                    $candidates[] = $file->getPathname();
                }
            }
            if (count($candidates) === 0) {
                $inventory = self::emptyInventory(
                    'knxproj',
                    'ETS .knxproj',
                    ['No project XML (0.xml) found inside the .knxproj archive.']
                );
            } else {
                $preferred = $candidates[0];
                foreach ($candidates as $candidate) {
                    if (preg_match('~/P-[^/]+/0\.xml$~i', $candidate)) {
                        $preferred = $candidate;
                        break;
                    }
                }
                $xml = (string) file_get_contents($preferred);
                $inventory = self::parseEtsXml($xml, 'knxproj', basename($path));
            }
        } catch (\Throwable $e) {
            $inventory = self::emptyInventory(
                'knxproj',
                'ETS .knxproj',
                ['The archive could not be read: ' . $e->getMessage()]
            );
        } finally {
            @unlink($base);
            @unlink($zipPath);
        }
        return $inventory;
    }

    private static function intToKnxGa(int $address): string
    {
        $main = ($address >> 11) & 0x1f;
        $middle = ($address >> 8) & 0x07;
        $sub = $address & 0xff;
        return $main . '/' . $middle . '/' . $sub;
    }

    private static function normalizeEtsDpt(?string $raw): array
    {
        $clean = trim((string) $raw);
        if ($clean === '') {
            return ['transform' => 'DPT:1.001'];
        }
        if (preg_match('/DPST?-(\d+)(?:-(\d+))?/i', $clean, $m)) {
            $code = $m[1] . '.' . str_pad($m[2] ?? '001', 3, '0', STR_PAD_LEFT);
        } elseif (preg_match('/(\d+)\.(\d{3})/', $clean, $m)) {
            $code = $m[1] . '.' . $m[2];
        } elseif (preg_match('/\b(\d+)\b/', $clean, $m)) {
            $code = $m[1] . '.001';
        } else {
            return ['transform' => 'DPT:1.001'];
        }
        return self::dptMetadata($code);
    }

    private static function dptMetadata(string $code): array
    {
        $result = ['transform' => 'DPT:' . $code];
        if (str_starts_with($code, '9.')) {
            $result['category'] = 'sensor';
            if ($code === '9.001') {
                $result['unit'] = '°C';
            } elseif ($code === '9.004') {
                $result['unit'] = 'lx';
            } elseif ($code === '9.007') {
                $result['unit'] = '%';
            }
        } elseif (str_starts_with($code, '5.001') || str_starts_with($code, '5.004')) {
            $result['unit'] = '%';
            $result['category'] = 'dimmer';
        } elseif (str_starts_with($code, '3.007')) {
            $result['category'] = 'dimmer';
        } elseif (str_starts_with($code, '12.') || str_starts_with($code, '13.') || str_starts_with($code, '14.')) {
            $result['category'] = 'energy';
            if (str_starts_with($code, '14.056')) {
                $result['unit'] = 'W';
            }
        } elseif (str_starts_with($code, '20.102')) {
            $result['category'] = 'climate';
        } elseif (str_starts_with($code, '17.') || str_starts_with($code, '18.')) {
            $result['category'] = 'scene';
        }
        return $result;
    }

    private static function inferCategory(string $text): string
    {
        $s = strtolower($text);
        if (preg_match('/dimm|brightness|helligkeit|dimmer/', $s)) {
            return 'dimmer';
        }
        if (preg_match('/shutter|blind|rollladen|jalousie|markise|cover|raffstore/', $s)) {
            return 'shutter';
        }
        if (preg_match('/temp|thermostat|hvac|heizung|klima|climate|sollwert|setpoint/', $s)) {
            return 'climate';
        }
        if (preg_match('/watt|kwh|power|energy|strom|z(ä|ae)hler|meter|pv|solar|battery|grid|leistung/', $s)) {
            return 'energy';
        }
        if (preg_match('/window|fenster|door|t(ü|ue)r|contact|kontakt|motion|pr(ä|ae)senz|presence|smoke|rauch|alarm/', $s)) {
            return 'contact';
        }
        if (preg_match('/media|sonos|tv|audio|speaker|lautsprecher|volume|player/', $s)) {
            return 'media';
        }
        if (preg_match('/scene|szene|zentral|all off|alles aus|panik/', $s)) {
            return 'scene';
        }
        if (preg_match('/licht|light|lampe|leuchte|decken|spot|wandlampe|beleuchtung/', $s)) {
            return 'light';
        }
        if (preg_match('/sensor|humidity|feuchte|lux|helligkeit|wind|rain|regen|co2|air/', $s)) {
            return 'sensor';
        }
        return 'switch';
    }

    private static function normalizeName(string $name): string
    {
        $clean = preg_replace(self::STATUS_PATTERN, '', $name);
        $clean = preg_replace('/[-_]+/', ' ', $clean);
        return trim(preg_replace('/\s+/', ' ', $clean));
    }

    /**
     * Build the inventory from a flat list of points. Points are paired into
     * one capability when a status point matches a command point by name.
     */
    private static function buildInventory(
        string $kind,
        string $label,
        array $points,
        array $floors,
        array $rooms,
        string $backend
    ): array {
        $inventory = self::emptyInventory($kind, $label);
        $inventory['floors'] = $floors;
        $inventory['rooms'] = $rooms;

        $roomByName = [];
        foreach ($rooms as $room) {
            $roomByName[strtolower($room['name'])] = $room['id'];
        }

        $consumed = [];
        $index = 0;
        foreach ($points as $i => $point) {
            if (isset($consumed[$i])) {
                continue;
            }
            $consumed[$i] = true;
            $name = $point['name'];
            $isStatus = (bool) preg_match(self::STATUS_PATTERN, $name);
            $capability = [
                'id' => 'cap_' . (++$index),
                'name' => $isStatus ? self::normalizeName($name) : $name,
                'sourceRef' => $point['id'] ?? ($kind . ':' . $i)
            ];
            $pointData = ['address' => $point['address']];
            if (!empty($point['transform'])) {
                $pointData['transform'] = $point['transform'];
            }
            if (!empty($point['unit'])) {
                $pointData['unit'] = $point['unit'];
            }

            if ($isStatus) {
                $capability['read'] = $pointData;
            } else {
                $base = strtolower(self::normalizeName($name));
                foreach ($points as $j => $candidate) {
                    if ($j === $i || isset($consumed[$j])) {
                        continue;
                    }
                    if (preg_match(self::STATUS_PATTERN, $candidate['name'])
                        && strtolower(self::normalizeName($candidate['name'])) === $base) {
                        $statusData = ['address' => $candidate['address']];
                        if (!empty($candidate['transform'])) {
                            $statusData['transform'] = $candidate['transform'];
                        }
                        $capability['read'] = $statusData;
                        $consumed[$j] = true;
                        break;
                    }
                }
                $capability['write'] = $pointData;
            }

            $category = $point['category'] ?? self::inferCategory($name . ' ' . ($point['notes'] ?? ''));
            if ($category === 'sensor' && preg_match('/\b(soll|setpoint|target|set)\b/i', $name)) {
                $category = 'climate';
            }
            if (in_array($category, ['sensor', 'contact'], true) && isset($capability['write']) && !isset($capability['read'])) {
                // read-only devices
                $capability['read'] = $capability['write'];
                unset($capability['write']);
            }

            $device = [
                'id' => 'dev_' . $index,
                'name' => self::normalizeName($name),
                'category' => $category,
                'capabilityIds' => [$capability['id']],
                'backend' => $backend
            ];
            if (!empty($point['roomId'])) {
                $device['roomId'] = $point['roomId'];
            } else {
                $haystack = strtolower(($point['notes'] ?? '') . ' ' . $name);
                foreach ($roomByName as $roomName => $roomId) {
                    if ($roomName !== '' && str_contains($haystack, $roomName)) {
                        $device['roomId'] = $roomId;
                        break;
                    }
                }
            }
            if (!empty($point['notes'])) {
                $device['notes'] = $point['notes'];
            }
            $inventory['devices'][] = $device;
            $inventory['capabilities'][] = $capability;
        }
        return $inventory;
    }

    private static function parseEtsXml(string $xml, string $kind, string $label): array
    {
        libxml_use_internal_errors(true);
        $dom = new \DOMDocument();
        if (!$dom->loadXML($xml)) {
            return self::emptyInventory($kind, $label, ['The XML file could not be parsed.']);
        }
        $xpath = new \DOMXPath($dom);

        // Floors and rooms from topology (knxproj)
        $floors = [];
        $rooms = [];
        $roomCounter = 0;
        foreach ($xpath->query('//*[local-name()="BuildingPart"] | //*[local-name()="Space"]') as $node) {
            /** @var \DOMElement $node */
            $type = $node->getAttribute('Type');
            $name = trim($node->getAttribute('Name'));
            if ($name === '') {
                continue;
            }
            if ($type === 'Floor') {
                $floors[] = ['id' => 'floor_' . (count($floors) + 1), 'name' => $name, 'order' => count($floors) + 1];
            } elseif (in_array($type, ['Room', 'Corridor', 'Stairway'], true)) {
                $floorId = null;
                for ($parent = $node->parentNode; $parent instanceof \DOMElement; $parent = $parent->parentNode) {
                    if (in_array($parent->getAttribute('Type'), ['Floor'], true) && trim($parent->getAttribute('Name')) !== '') {
                        foreach ($floors as $floor) {
                            if ($floor['name'] === trim($parent->getAttribute('Name'))) {
                                $floorId = $floor['id'];
                                break 2;
                            }
                        }
                    }
                }
                if ($floorId === null && count($floors) > 0) {
                    $floorId = $floors[0]['id'];
                }
                $rooms[] = [
                    'id' => 'room_' . (++$roomCounter),
                    'name' => $name,
                    'floorId' => $floorId
                ];
            }
        }

        $points = [];
        foreach ($xpath->query('//*[local-name()="GroupAddress"]') as $node) {
            /** @var \DOMElement $node */
            $address = trim($node->getAttribute('Address'));
            if ($address === '') {
                continue;
            }
            if (ctype_digit($address)) {
                $address = self::intToKnxGa((int) $address);
            }
            $name = trim($node->getAttribute('Name'));
            if ($name === '') {
                $name = 'Group Address ' . $address;
            }
            $dpt = self::normalizeEtsDpt($node->getAttribute('DatapointType') ?: $node->getAttribute('DPTs'));
            $points[] = [
                'id' => $node->getAttribute('Id') ?: $address,
                'name' => $name,
                'address' => $address,
                'transform' => $dpt['transform'],
                'unit' => $dpt['unit'] ?? null,
                'category' => $dpt['category'] ?? null,
                'notes' => trim($node->getAttribute('Description')) ?: null
            ];
        }

        $inventory = self::buildInventory($kind, $label, $points, $floors, $rooms, 'knxd');
        if (count($points) === 0) {
            $inventory['warnings'][] = 'No GroupAddress entries were found in the file.';
            $inventory['sources'][0]['warnings'] = $inventory['warnings'];
        }
        return $inventory;
    }

    private static function parseEtsCsv(string $content, string $filename): array
    {
        $lines = array_values(array_filter(array_map('trim', preg_split('/\r?\n/', $content)), function ($l) {
            return $l !== '';
        }));
        if (count($lines) < 2) {
            return self::emptyInventory('ets-csv', $filename, ['The CSV file is empty.']);
        }
        $delimiter = substr_count($lines[0], ';') >= substr_count($lines[0], ',') ? ';' : ',';
        $headers = array_map(function ($h) {
            return strtolower(trim($h, " \t\"'"));
        }, str_getcsv($lines[0], $delimiter));
        $col = function (array $row, array $names) use ($headers, $delimiter) {
            foreach ($names as $name) {
                $idx = array_search($name, $headers, true);
                if ($idx !== false && isset($row[$idx])) {
                    return trim($row[$idx], " \t\"'");
                }
            }
            return '';
        };
        $points = [];
        for ($i = 1; $i < count($lines); $i++) {
            $row = str_getcsv($lines[$i], $delimiter);
            $address = $col($row, ['address', 'group address', 'ga', 'adresse']);
            if ($address === '') {
                continue;
            }
            if (ctype_digit($address)) {
                $address = self::intToKnxGa((int) $address);
            }
            $name = $col($row, ['name', 'label', 'bezeichnung', 'description']) ?: ('Group Address ' . $address);
            $dpt = self::normalizeEtsDpt($col($row, ['datapointtype', 'datapoint type', 'dpt', 'datentyp']));
            $points[] = [
                'name' => $name,
                'address' => $address,
                'transform' => $dpt['transform'],
                'unit' => $dpt['unit'] ?? null,
                'category' => $dpt['category'] ?? null,
                'notes' => $col($row, ['description', 'beschreibung'])
            ];
        }
        return self::buildInventory('ets-csv', $filename, $points, [], [], 'knxd');
    }

    private static function parseOpenHabItems(string $content, string $filename): array
    {
        $points = [];
        foreach (preg_split('/\r?\n/', $content) as $line) {
            $line = trim($line);
            if ($line === '' || str_starts_with($line, '//') || str_starts_with($line, '#')) {
                continue;
            }
            if (preg_match('/^(Switch|Dimmer|Number|String|Rollershutter|Contact|DateTime|Player|Group)\s+([A-Za-z0-9_]+)\s*(?:"([^"]*)")?\s*(?:\(([^)]*)\))?/', $line, $m)) {
                $type = $m[1];
                $item = $m[2];
                $label = isset($m[3]) && $m[3] !== '' ? $m[3] : $item;
                $category = 'switch';
                $lowerType = strtolower($type);
                if ($lowerType === 'dimmer') {
                    $category = 'dimmer';
                } elseif ($lowerType === 'rollershutter') {
                    $category = 'shutter';
                } elseif ($lowerType === 'contact') {
                    $category = 'contact';
                } elseif ($lowerType === 'number') {
                    $category = self::inferCategory($label);
                } elseif ($lowerType === 'string') {
                    $category = 'sensor';
                } elseif ($lowerType === 'player') {
                    $category = 'media';
                }
                $points[] = [
                    'id' => $item,
                    'name' => $label,
                    'address' => $item,
                    'category' => $category,
                    'notes' => $m[4] ?? null
                ];
            }
        }
        $inventory = self::buildInventory('openhab-items', $filename, $points, [], [], 'openhab');
        if (count($points) === 0) {
            $inventory['warnings'][] = 'No openHAB items were found in the file.';
            $inventory['sources'][0]['warnings'] = $inventory['warnings'];
        }
        return $inventory;
    }

    private static function parseJson(string $content, string $filename): array
    {
        $data = json_decode($content, true);
        if ($data === null) {
            return self::emptyInventory('openhab-json', $filename, ['The JSON file could not be parsed.']);
        }
        $items = null;
        $kind = 'openhab-json';
        if (isset($data['data']['entities']) && is_array($data['data']['entities'])) {
            $items = $data['data']['entities'];
            $kind = 'homeassistant-json';
        } elseif (array_values($data) === $data) {
            $first = $data[0] ?? null;
            if (is_array($first) && (isset($first['entity_id']) || isset($first['attributes']))) {
                $items = $data;
                $kind = 'homeassistant-json';
            } else {
                $items = $data;
            }
        }
        if (!is_array($items)) {
            return self::emptyInventory($kind, $filename, ['No items or entities were found in the JSON file.']);
        }
        $points = [];
        foreach ($items as $item) {
            if (!is_array($item)) {
                continue;
            }
            if (isset($item['entity_id'])) {
                $name = $item['attributes']['friendly_name'] ?? $item['entity_id'];
                $domain = explode('.', (string) $item['entity_id'])[0];
                $category = self::inferCategory($name . ' ' . $domain);
                if ($domain === 'light') {
                    $category = 'light';
                } elseif ($domain === 'cover') {
                    $category = 'shutter';
                } elseif ($domain === 'climate') {
                    $category = 'climate';
                } elseif ($domain === 'sensor' || $domain === 'binary_sensor') {
                    $category = 'sensor';
                }
                $points[] = [
                    'id' => $item['entity_id'],
                    'name' => $name,
                    'address' => $item['entity_id'],
                    'category' => $category,
                    'unit' => $item['attributes']['unit_of_measurement'] ?? null
                ];
            } elseif (isset($item['name'])) {
                $name = $item['label'] ?? $item['name'];
                $type = strtolower((string) ($item['type'] ?? ''));
                $category = 'switch';
                if ($type === 'dimmer') {
                    $category = 'dimmer';
                } elseif ($type === 'rollershutter') {
                    $category = 'shutter';
                } elseif ($type === 'contact') {
                    $category = 'contact';
                } elseif ($type === 'number') {
                    $category = self::inferCategory($name);
                }
                $state = $item['stateDescription']['pattern'] ?? '';
                $unit = null;
                if (preg_match('/%\s*unit\s*,\s*([^}]+)/', $state, $m)) {
                    $unit = trim($m[1]);
                }
                $points[] = [
                    'id' => $item['name'],
                    'name' => $name,
                    'address' => $item['name'],
                    'category' => $category,
                    'unit' => $unit
                ];
            }
        }
        $inventory = self::buildInventory($kind, $filename, $points, [], [], $kind === 'homeassistant-json' ? 'homeassistant' : 'openhab');
        if (count($points) === 0) {
            $inventory['warnings'][] = 'No items or entities were found in the JSON file.';
            $inventory['sources'][0]['warnings'] = $inventory['warnings'];
        }
        return $inventory;
    }
}
