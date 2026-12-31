import assert from "node:assert/strict";
import { test } from "node:test";
import type { SparqlBinding } from "../sparql/client.js";
import { mapWikidataStations } from "../wikidata/mapping.js";
import { stationsByOperationalPoint } from "../wikidata/operationalPoints.js";
import { enrichPrimaryLocations, mapPrimaryLocations } from "./primaryLocations.js";

const results = (bindings: SparqlBinding[]) => ({ head: { vars: [] }, results: { bindings } });
const lit = (value: string) => ({ type: "literal" as const, value });
const uri = (value: string) => ({ type: "uri" as const, value });

const row = (code: string, geometry: { wkt?: string; opWkt?: string }): SparqlBinding => ({
  pl: uri(`pl/${code}`),
  plCode: lit(code),
  op: uri(`op/${code}`),
  opUopid: lit(`OP${code}`),
  opName: lit(`Station ${code}`),
  ...(geometry.wkt && { wkt: lit(geometry.wkt) }),
  ...(geometry.opWkt && { opWkt: lit(geometry.opWkt) }),
});

test("a primary location's own geometry wins over its operational point's", () => {
  const { features } = mapPrimaryLocations(
    results([row("LU1", { wkt: "POINT(6.1 49.6)", opWkt: "POINT(6.0 49.0)" })])
  );
  assert.deepEqual(features[0].geometry.coordinates, [6.1, 49.6]);
  assert.equal(features[0].properties.positionFrom, "primary-location");
});

test("without its own geometry it sits at its operational point, flagged", () => {
  const { features } = mapPrimaryLocations(
    results([
      row("CH1", { opWkt: "POINT(8.5 47.4)" }),
      // Unparseable own geometry falls back the same way.
      row("CH2", { wkt: "POINT EMPTY", opWkt: "POINT(7.4 46.9)" }),
      // Nothing to place it with: skipped, not thrown.
      row("CH3", {}),
    ])
  );
  assert.deepEqual(
    features.map((f) => [f.properties.primaryLocationCode, f.geometry.coordinates, f.properties.positionFrom]),
    [
      ["CH1", [8.5, 47.4], "operational-point"],
      ["CH2", [7.4, 46.9], "operational-point"],
    ],
  );
});

test("Wikidata is joined onto cached RINF data, leaving unmatched features alone", () => {
  const rinf = mapPrimaryLocations(
    results([row("CH07000", { opWkt: "POINT(7.4395 46.9488)" }), row("CH99999", { opWkt: "POINT(8 47)" })]),
  );
  const index = mapWikidataStations(
    results([{ station: uri("http://www.wikidata.org/entity/Q28870"), uic: lit("8507000"), coord: lit("Point(7.439 46.949)"), wifi: uri("http://www.wikidata.org/entity/Q1543615") }]),
    "CH",
    "85",
  );
  const [bern, other] = enrichPrimaryLocations(rinf, index).features;
  assert.equal(bern.properties.wikidata?.matchedBy, "uic-station-code");
  assert.equal(bern.properties.wikidata?.wifi, "free");
  assert.equal(other, rinf.features[1]); // untouched, same object
  assert.equal(rinf.features[0].properties.wikidata, undefined); // the cached input isn't mutated
});

// Several current operational points can share a primary location (445 in
// France, measured live 2026-12-10). The cases below are real ones.

const OP_TYPE = "http://data.europa.eu/949/concepts/op-types/";

/** One row per primary location and operational point, as
 *  buildPrimaryLocationsQuery returns them. */
const pair = (
  plCode: string,
  op: { uopid: string; name: string; type?: string; wkt?: string; iri?: string },
  plWkt?: string,
): SparqlBinding => ({
  pl: uri(`pl/${plCode}`),
  plCode: lit(plCode),
  op: uri(op.iri ?? `op/${op.uopid}`),
  opUopid: lit(op.uopid),
  opName: lit(op.name),
  ...(op.type && { opType: uri(OP_TYPE + op.type) }),
  ...(op.wkt && { opWkt: lit(op.wkt) }),
  ...(plWkt && { wkt: lit(plWkt) }),
});

const ESTAQUE = { uopid: "FR0000002295", name: "L'Estaque", type: "10", wkt: "POINT(5.3236 43.3637)" };
const FAISCEAU = { uopid: "FR0000008895", name: "Faisceau impair", type: "50", wkt: "POINT(5.3251 43.3641)" };

test("of the points sharing a primary location, the station is described, wherever its row comes", () => {
  for (const rows of [
    [pair("FR07191", FAISCEAU), pair("FR07191", ESTAQUE)],
    [pair("FR07191", ESTAQUE), pair("FR07191", FAISCEAU)],
  ]) {
    const [f] = mapPrimaryLocations(results(rows)).features;
    assert.equal(f.properties.operationalPointUopid, "FR0000002295");
    assert.equal(f.properties.operationalPointType, "station");
    // No position of its own: drawn at the station, not at the depot.
    assert.deepEqual(f.geometry.coordinates, [5.3236, 43.3637]);
    assert.deepEqual(f.properties.otherOperationalPoints, [
      { uopid: "FR0000008895", name: { status: "value", value: "Faisceau impair" }, rinfUri: "op/FR0000008895", type: "depot or workshop" },
    ]);
  }
});

test("a point far from where the primary location is drawn isn't the one described", () => {
  // FR09158 is drawn by Paris; the lower uopid is a yard in Moselle.
  const plWkt = "POINT(+2.435301 48.9323341)";
  const [f] = mapPrimaryLocations(
    results([
      pair("FR09158", { uopid: "FR0000007551", name: "Faisceau pair de Loudrefing", type: "50", wkt: "POINT(6.8816957 48.858166)" }, plWkt),
      pair("FR09158", { uopid: "FR0000015855", name: "Dépôt", type: "60", wkt: "POINT(2.4311108 48.9316737)" }, plWkt),
    ]),
  ).features;
  assert.equal(f.properties.operationalPointUopid, "FR0000015855");
  assert.equal(f.properties.positionFrom, "primary-location");
  assert.deepEqual(f.properties.otherOperationalPoints?.map((o) => o.uopid), ["FR0000007551"]);
});

test("a station a kilometre or so from the primary location is still the one described", () => {
  // Miramas station is 1.04 km from FR07223's position; its junction sits on it.
  const plWkt = "POINT(+5.0014691 43.571595)";
  const [f] = mapPrimaryLocations(
    results([
      pair("FR07223", { uopid: "FR0000016536", name: "Bif 830361/935000", type: "80", wkt: "POINT(5.0014691 43.571595)" }, plWkt),
      pair("FR07223", { uopid: "FR0000003484", name: "Miramas", type: "10", wkt: "POINT(5.0009912 43.5809042)" }, plWkt),
    ]),
  ).features;
  assert.equal(f.properties.operationalPointUopid, "FR0000003484");
});

test("between points of the same kind the lowest uopid is described, and a single point lists no others", () => {
  const junctions = [
    pair("FR04837", { uopid: "FR0000000938", name: "Bif Rac Ouest", type: "80", wkt: "POINT(-0.51 44.93)" }),
    pair("FR04837", { uopid: "FR0000000262", name: "Bif Rac Est", type: "80", wkt: "POINT(-0.50 44.93)" }),
  ];
  const [f] = mapPrimaryLocations(results(junctions)).features;
  assert.equal(f.properties.operationalPointUopid, "FR0000000262");
  const [single] = mapPrimaryLocations(results([junctions[0]])).features;
  assert.equal(single.properties.otherOperationalPoints, undefined);
});

test("two current versions of one point are one point", () => {
  const [f] = mapPrimaryLocations(
    results([
      pair("LU1", { uopid: "LU0001", name: "A", type: "10", iri: "op/v2" }, "POINT(6.1 49.6)"),
      pair("LU1", { uopid: "LU0001", name: "A", type: "10", iri: "op/v1" }, "POINT(6.1 49.6)"),
    ]),
  ).features;
  assert.equal(f.properties.operationalPointRinfUri, "op/v1");
  assert.equal(f.properties.otherOperationalPoints, undefined);
});

test("without its own position, a point that has one is described first, so the location is still drawn", () => {
  const [f] = mapPrimaryLocations(
    results([
      pair("CH1", { uopid: "CH0001", name: "Station without geometry", type: "10" }),
      pair("CH1", { uopid: "CH0002", name: "Junction", type: "80", wkt: "POINT(8.5 47.4)" }),
    ]),
  ).features;
  assert.equal(f.properties.operationalPointUopid, "CH0002");
  assert.deepEqual(f.geometry.coordinates, [8.5, 47.4]);
});

test("the Wikidata station of a shared primary location goes to its station, not to the depot", () => {
  const rinf = mapPrimaryLocations(results([pair("FR07191", FAISCEAU), pair("FR07191", ESTAQUE)]));
  const index = mapWikidataStations(
    results([{ station: uri("http://www.wikidata.org/entity/Q3214498"), plc: lit("FR07191") }]),
    "FR",
    "87",
  );
  const byPoint = stationsByOperationalPoint(enrichPrimaryLocations(rinf, index), index);
  assert.equal(byPoint["FR0000002295"]?.qid, "Q3214498");
  assert.equal(byPoint["FR0000008895"], undefined);
});
