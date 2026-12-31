import assert from "node:assert/strict";
import { test } from "node:test";
import { BadRequestError } from "../errors.js";
import {
  buildDescribeQuery,
  buildOperationalPointDetailQuery,
  buildOperationalPointsQuery,
  buildPrimaryLocationsQuery,
  buildTunnelsQuery,
  buildSectionsOfLineQuery,
} from "./queries.js";

const SOL = "http://data.europa.eu/949/sectionOfLine/a10bfd42c5";

test("describe: outgoing puts the IRI in subject position", () => {
  const q = buildDescribeQuery(SOL, "out");
  assert.match(q, new RegExp(`<${SOL}> \\?p \\?node`));
});

test("describe: incoming puts the IRI in object position", () => {
  const q = buildDescribeQuery(SOL, "in");
  assert.match(q, new RegExp(`\\?node \\?p <${SOL}>`));
});

test("describe: caps rows in the inner subquery, one past the limit", () => {
  assert.match(buildDescribeQuery(SOL, "out", 50), /LIMIT 51 \}/);
});

test("describe: rejects IRIs that could break out of <...>", () => {
  for (const bad of [
    "http://x/> } ; DROP ALL ; <http://y",
    "http://x/a b",
    'http://x/"',
    "http://x/{",
    "urn:not-http",
    "javascript:alert(1)",
    "",
  ]) {
    assert.throws(() => buildDescribeQuery(bad, "out"), BadRequestError, bad);
  }
});

test("describe: rejects over-long IRIs", () => {
  assert.throws(() =>
    buildDescribeQuery(`http://x/${"a".repeat(2000)}`, "out"),
  );
});

test("detail: accepts the uopid shapes RINF really uses", () => {
  // Real examples / shapes from the live register (SE, LU, NO, NL, IE).
  for (const uopid of ["FR0000007913", "LUPf-K", "SEArne", "SE Ög", "NOØst", "IE+12", "DE0UVIU"]) {
    assert.doesNotThrow(() => buildOperationalPointDetailQuery(uopid), uopid);
    assert.match(buildOperationalPointDetailQuery(uopid), new RegExp(`era:uopid "${uopid.replace("+", "\\+")}"`));
  }
});

test("detail: rejects anything that could leave the string literal", () => {
  for (const bad of ['FR1" } #', "FR1\\", "FR1\nX", "FR1}", "FR1'", "", "A".repeat(21)]) {
    assert.throws(() => buildOperationalPointDetailQuery(bad), BadRequestError, JSON.stringify(bad));
  }
});

test("operational points: only accepts a two-letter country prefix", () => {
  assert.throws(() => buildOperationalPointsQuery("FRA"));
  assert.match(buildOperationalPointsQuery("FR"), /STRSTARTS\(\?uopid, "FR"\)/);
});

test("germany uses the annual-begin validity strategy", () => {
  assert.match(buildOperationalPointsQuery("DE"), /YEAR\(\?beginOp\) = YEAR\(NOW\(\)\)/);
  assert.doesNotMatch(buildOperationalPointsQuery("FR"), /YEAR\(\?beginOp\)/);
});

// Regression tests for the 2026-10 data fixes (see validNow / geometryOf).
test("validity: open-ended windows and unversioned subjects are kept", () => {
  const q = buildOperationalPointsQuery("CH");
  // Any XSD time property is read (Austrian IMs use inXSDDateTimeStamp)...
  assert.match(q, /time:hasBeginning\/\(time:inXSDDate\|time:inXSDDateTimeStamp\|time:inXSDDateTime\) \?beginRawOp/);
  // ...and the end is optional.
  assert.match(q, /OPTIONAL \{\s*\?validityOp time:hasEnd\//);
  assert.match(q, /!BOUND\(\?endOp\) \|\| \?endOp >= xsd:date\(NOW\(\)\)/);
  assert.match(q, /FILTER\(NOT EXISTS \{ \?op era:validity \?anyValidityOp \} \|\| EXISTS \{/);
});

test("geometry: read from the net reference or directly from the subject", () => {
  const q = buildSectionsOfLineQuery("NO");
  assert.match(q, /COALESCE\(SAMPLE\(\?netWkt\), SAMPLE\(\?directWkt\)\)/); // net reference preferred
  assert.match(q, /OPTIONAL \{ \?sol geo:hasGeometry\/geo:asWKT \?directWkt \. \}/);
});

test("helper subqueries are scoped, never store-wide", () => {
  // era:inCountry is on 800k+ subjects; an unscoped subquery cost ~70s.
  assert.match(buildOperationalPointsQuery("LU"), /\?op a era:OperationalPoint ; era:inCountry \?countryURIx/);
  // Detail lookups pin every subquery to the uopid (12s -> 0.1s).
  const detail = buildOperationalPointDetailQuery("LUPf-K");
  for (const p of ["era:opName", "era:opType", "era:inCountry", "era:hasPart", "era:primaryLocation/"]) {
    assert.match(detail, new RegExp(`a era:OperationalPoint ; era:uopid "LUPf-K" ; ${p}`), p);
  }
});

test("primary locations: one correlated aggregate per location and operational point", () => {
  const q = buildPrimaryLocationsQuery("DE");
  // Several current points can share a primary location: one row per pair,
  // so mapPrimaryLocations can choose among them.
  assert.match(q, /GROUP BY \?pl \?op$/);
  assert.match(q, /MIN\(\?opTypeX\) AS \?opType/);
  // Positions by MIN, not SAMPLE: the same one on every load.
  assert.match(q, /COALESCE\(MIN\(\?netWkt\), MIN\(\?directWkt\)\) AS \?wkt/);
  assert.doesNotMatch(q, /SAMPLE\(\?\w*Wkt\)/);
  assert.doesNotMatch(q, /SELECT \?\w+ \(SAMPLE\(\?\w+\) AS \?\w+\) WHERE/); // no per-subject subqueries
  assert.match(q, /YEAR\(\?beginOp\) = YEAR\(NOW\(\)\)/); // Germany keeps annual-begin
});

test("tunnels are scoped by provider graphs, not era:inCountry", () => {
  const q = buildTunnelsQuery("AT", ["http://data.europa.eu/949/graph/0081"]);
  assert.match(q, /VALUES \?g \{ <http:\/\/data\.europa\.eu\/949\/graph\/0081> \}/);
  assert.match(q, /SELECT DISTINCT \?t WHERE/);
  assert.doesNotMatch(q, /era:inCountry/);
  assert.match(q, /geo:startLocation\/geo:asWKT \?startX ; geo:endLocation\/geo:asWKT \?endX/);
  assert.match(q, /FILTER\(BOUND\(\?wkt\) \|\| BOUND\(\?startWkt\)\)/);
  assert.match(buildTunnelsQuery("DE", ["http://data.europa.eu/949/graph/0080"]), /YEAR\(\?beginT\) = YEAR\(NOW\(\)\)/);
  assert.throws(() => buildTunnelsQuery("AT", ["http://x/> } DROP ALL #"]));
});

test("primary locations without their own geometry are kept, with their point's", () => {
  const q = buildPrimaryLocationsQuery("CH");
  assert.match(q, /AS \?opWkt\)/);
  assert.match(q, /\?op era:netReference\/geo:hasGeometry\/geo:asWKT \?opNetWkt/);
  assert.match(q, /\?op geo:hasGeometry\/geo:asWKT \?opDirectWkt/);
  // Own geometry is no longer required on its own.
  assert.doesNotMatch(q, /FILTER\(BOUND\(\?netWkt\) \|\| BOUND\(\?directWkt\)\)/);
});

test("greece filters on its RINF uopid prefix GR, not its registry code EL", () => {
  assert.match(buildOperationalPointsQuery("EL"), /STRSTARTS\(\?uopid, "GR"\)/);
  assert.match(buildSectionsOfLineQuery("EL"), /STRSTARTS\(\?opStartUopid, "GR"\)/);
  assert.match(buildPrimaryLocationsQuery("EL"), /STRSTARTS\(\?opUopidX, "GR"\)/);
  assert.doesNotThrow(() => buildOperationalPointDetailQuery("GR1234"));
});
