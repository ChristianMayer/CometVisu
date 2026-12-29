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

use OpenAPIServer\AiImport;

$check = function ($condition, $message) {
    if (!$condition) {
        throw new RuntimeException($message);
    }
};

// ETS XML export with a command/status pair, a dimmer and a read-only sensor
$ets = <<<'XML'
<KNX><Project><Installations><Installation><Topology>
<BuildingPart Type="Floor" Name="Ground floor"><Space Type="Room" Name="Living room"/></BuildingPart>
</Topology><GroupAddresses>
<GroupAddress Id="1" Address="3073" Name="Living room Light" DatapointType="DPST-1-1"/>
<GroupAddress Id="2" Address="3074" Name="Living room Light Status" DatapointType="DPST-1-1"/>
<GroupAddress Id="3" Address="3075" Name="Living room Dimmer" DatapointType="DPST-5-1"/>
<GroupAddress Id="4" Address="3076" Name="Outdoor Temperature" DatapointType="DPST-9-1"/>
</GroupAddresses></Installation></Installations></Project></KNX>
XML;
$path = tempnam(sys_get_temp_dir(), "cv-ai-import-");
file_put_contents($path, $ets);
try {
    $inventory = AiImport::parseFile($path, "ets_test.xml");
    $check(count($inventory["devices"]) === 3, "Expected 3 devices from the ETS XML");
    $check(count($inventory["rooms"]) === 1 && $inventory["rooms"][0]["name"] === "Living room", "Room topology not parsed");
    $light = null;
    foreach ($inventory["capabilities"] as $capability) {
        if ($capability["name"] === "Living room Light") {
            $light = $capability;
        }
    }
    $check($light !== null, "Light capability missing");
    $check(isset($light["write"]["address"], $light["read"]["address"]), "Command/status pair was not merged");
    $check($light["write"]["address"] === "1/4/1" && $light["read"]["address"] === "1/4/2", "Addresses were decoded wrongly");
    $sensor = null;
    foreach ($inventory["capabilities"] as $capability) {
        if ($capability["name"] === "Outdoor Temperature") {
            $sensor = $capability;
        }
    }
    $check($sensor !== null && isset($sensor["read"]) && !isset($sensor["write"]), "Sensor should be read-only");
} finally {
    @unlink($path);
}

// openHAB items file
$items = "Switch Light_Kitchen \"Kitchen Light\" (gKitchen) { channel=\"knx:device:bridge:generic:light\" }\n";
$path = tempnam(sys_get_temp_dir(), "cv-ai-import-");
file_put_contents($path, $items);
try {
    $inventory = AiImport::parseFile($path, "test.items");
    $check(count($inventory["devices"]) === 1, "Expected 1 device from the openHAB items file");
    $check($inventory["devices"][0]["name"] === "Kitchen Light", "openHAB label not used");
    $check($inventory["capabilities"][0]["write"]["address"] === "Light_Kitchen", "openHAB item identifier missing");
} finally {
    @unlink($path);
}

// Home Assistant states JSON
$json = json_encode([
    ["entity_id" => "light.living_room", "state" => "on", "attributes" => ["friendly_name" => "Living Room Lamp"]],
    ["entity_id" => "sensor.outdoor_temperature", "state" => "5", "attributes" => ["friendly_name" => "Outdoor Temperature", "unit_of_measurement" => "°C"]]
]);
$path = tempnam(sys_get_temp_dir(), "cv-ai-import-");
file_put_contents($path, $json);
try {
    $inventory = AiImport::parseFile($path, "states.json");
    $check(count($inventory["devices"]) === 2, "Expected 2 devices from the JSON file");
    $check($inventory["sources"][0]["kind"] === "homeassistant-json", "Home Assistant source kind missing");
} finally {
    @unlink($path);
}

echo "AI import tests passed\n";
