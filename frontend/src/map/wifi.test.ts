import assert from "node:assert/strict";
import { test } from "node:test";
import type { OperationalPointWikidataMap } from "@carto-rinf/shared-types";
import {
  boundsOfStations,
  isRecordedWifi,
  isWifiKey,
  tallyWifi,
  wifiFilterExpression,
  wifiHighlightExpression,
  wifiStations,
  withWifiKey,
} from "./wifi";

const points = (...uopids: string[]) => ({
  type: "FeatureCollection" as const,
  features: uopids.map((uopid) => ({
    type: "Feature" as const,
    geometry: { type: "Point" as const, coordinates: [6, 49] },
    properties: { uopid },
  })),
});
const stations: OperationalPointWikidataMap = {
  LU1: { qid: "Q1", wifi: "free", matchedBy: "era-id", matchedValue: "LU1" },
  LU2: { qid: "Q2", wifi: "none", matchedBy: "primary-location-code", matchedValue: "LU02" },
  LU3: { qid: "Q3", matchedBy: "uic-station-code", matchedValue: "8200003" },
};

test("points get the Wi-Fi of their matched station, else no-data", () => {
  const keys = withWifiKey(points("LU1", "LU2", "LU3", "LU4"), stations).features.map((f) => f.properties.wifiKey);
  assert.deepEqual(keys, ["free", "none", "no-data", "no-data"]);
  assert.deepEqual(
    withWifiKey(points("LU1"), undefined).features.map((f) => f.properties.wifiKey),
    ["no-data"],
  );
});

test("the tally counts each point once and tells matched from recorded", () => {
  const tally = tallyWifi(points("LU1", "LU1", "LU2", "LU3", "LU4"), stations);
  assert.deepEqual(tally.counts, { free: 1, paid: 0, available: 0, none: 1, "no-data": 2 });
  assert.equal(tally.matched, 3);
  assert.equal(tally.total, 4);
});

test("the filter keeps one Wi-Fi key, or everything", () => {
  assert.deepEqual(wifiFilterExpression("free"), ["==", ["get", "wifiKey"], "free"]);
  assert.deepEqual(wifiFilterExpression(null), ["boolean", true]);
  assert.ok(isWifiKey("no-data"));
  assert.ok(!isWifiKey("gratis"));
  assert.ok(!isWifiKey(null));
});

const named = (...rows: [uopid: string, name: string | null, lon: number][]) => ({
  type: "FeatureCollection" as const,
  features: rows.map(([uopid, name, lon]) => ({
    type: "Feature" as const,
    geometry: { type: "Point" as const, coordinates: [lon, 49.5] },
    properties: {
      uopid,
      rinfUri: `http://data.europa.eu/949/operationalPoint/${uopid}`,
      name: name === null ? ({ status: "not_available_in_rinf" } as const) : ({ status: "value", value: name } as const),
    },
  })),
});

test("the list holds the filter's points, once each, by name, with what they link to", () => {
  const map: OperationalPointWikidataMap = {
    ...stations,
    LU5: { qid: "Q5", wifi: "free", matchedBy: "primary-location-code", matchedValue: "LU05" },
  };
  const list = wifiStations(named(["LU5", "Wasserbillig", 6.5], ["LU1", "Belval", 5.9], ["LU1", "Belval", 5.9], ["LU2", "Bettembourg", 6.1]), map, "free");
  assert.deepEqual(list.map((e) => e.name), ["Belval", "Wasserbillig"]);
  assert.equal(list[0].station.qid, "Q1");
  assert.equal(list[0].rinfUri, "http://data.europa.eu/949/operationalPoint/LU1");
  assert.deepEqual([list[0].lon, list[0].lat], [5.9, 49.5]);
  assert.deepEqual(boundsOfStations(list), [5.9, 49.5, 6.5, 49.5]);
});

test("a point without a RINF name is listed by its uopid; no-data and no filter list nothing", () => {
  assert.deepEqual(wifiStations(named(["LU1", null, 6]), stations, "free").map((e) => e.name), ["LU1"]);
  assert.deepEqual(wifiStations(named(["LU4", "Kautenbach", 6]), stations, "no-data"), []);
  assert.deepEqual(wifiStations(named(["LU1", "Belval", 6]), stations, null), []);
  assert.deepEqual(wifiStations(named(["LU1", "Belval", 6]), undefined, "free"), []);
  assert.equal(boundsOfStations([]), null);
});

test("the map rings the filter's points only when they have a station to link", () => {
  assert.deepEqual(wifiHighlightExpression("free"), ["==", ["get", "wifiKey"], "free"]);
  assert.deepEqual(wifiHighlightExpression("no-data"), ["boolean", false]);
  assert.deepEqual(wifiHighlightExpression(null), ["boolean", false]);
  assert.ok(isRecordedWifi("none"));
  assert.ok(!isRecordedWifi("no-data"));
});
