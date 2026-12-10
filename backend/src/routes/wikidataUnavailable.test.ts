import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { buildApp } from "../app.js";
import { SPARQL_ENDPOINT, WIKIDATA_SPARQL_ENDPOINT } from "../config.js";

// Both SPARQL clients go through the global fetch, so faking it drives the
// real routes offline. RINF answers with an empty result, except for what a
// test needs: a provider graph and one bridge for Norway's bridges layer.
// Wikidata is down unless `wikidataUp` is set; each test uses its own
// country, because a failure keeps Wikidata from being asked again for that
// country for a few minutes.

const results = (vars: string[], bindings: Record<string, { type: string; value: string }>[]) =>
  Response.json({ head: { vars }, results: { bindings } });

let wikidataUp = false;
let wikidataCalls = 0;

mock.method(console, "error", () => {});
mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url.startsWith(WIKIDATA_SPARQL_ENDPOINT)) {
    wikidataCalls++;
    return wikidataUp ? results([], []) : new Response("Too many requests", { status: 429 });
  }
  if (url === SPARQL_ENDPOINT) {
    const query = new URLSearchParams(String(init?.body)).get("query") ?? "";
    if (query.includes("COUNT(DISTINCT ?op)")) {
      return results(
        ["g", "prefix", "n"],
        [
          {
            g: { type: "uri", value: "http://data.europa.eu/949/graph/0076" },
            prefix: { type: "literal", value: "NO" },
            n: { type: "literal", value: "10" },
          },
        ],
      );
    }
    if (query.includes("era:Bridge")) {
      return results(
        ["s", "wkt"],
        [
          {
            s: { type: "uri", value: "http://data.europa.eu/949/bridge/test" },
            wkt: { type: "literal", value: "POINT (10.75 59.91)" },
          },
        ],
      );
    }
    return results([], []);
  }
  throw new Error(`Unexpected fetch in test: ${url}`);
});

const app = await buildApp({ logger: false, rateLimitPerMinute: 1000 });
test.after(() => app.close());

test("layers say Wikidata is unavailable instead of reading as no match", async () => {
  wikidataUp = false;
  for (const url of ["/api/primary-locations?country=LU", "/api/tunnels?country=LU"]) {
    const res = await app.inject(url);
    assert.equal(res.statusCode, 200, url);
    const body = res.json();
    assert.equal(body.status, "ok", url);
    assert.equal(body.wikidata, "unavailable", url);
  }
});

test("Wikidata isn't asked again within the retry window, and the flag stays", async () => {
  wikidataUp = false;
  const before = wikidataCalls;
  const res = await app.inject("/api/tunnels?country=LU");
  assert.equal(res.json().wikidata, "unavailable");
  assert.equal(wikidataCalls, before);
});

test("the stations matched to operational points answer 503, not an empty map", async () => {
  wikidataUp = false;
  const res = await app.inject("/api/wikidata/stations?country=LU");
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.json(), {
    status: "error",
    message: "Wikidata's query service didn't answer. Try again in a few minutes.",
  });
});

test("bridges are flagged too, when RINF has any", async () => {
  wikidataUp = false;
  const res = await app.inject("/api/infrastructure/bridges?country=NO");
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.data.features.length, 1);
  assert.equal(body.wikidata, "unavailable");
});

test("layers without a Wikidata counterpart are never flagged", async () => {
  wikidataUp = false;
  const res = await app.inject("/api/infrastructure/signals?country=NO");
  assert.equal(res.statusCode, 200);
  assert.equal("wikidata" in res.json(), false);
});

test("no flag when Wikidata answers", async () => {
  wikidataUp = true;
  for (const url of [
    "/api/primary-locations?country=BE",
    "/api/tunnels?country=BE",
    "/api/wikidata/stations?country=BE",
  ]) {
    const res = await app.inject(url);
    assert.equal(res.statusCode, 200, url);
    assert.equal("wikidata" in res.json(), false, url);
  }
});
