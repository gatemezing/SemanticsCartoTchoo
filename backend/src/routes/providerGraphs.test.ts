import assert from "node:assert/strict";
import { test } from "node:test";
import type { SparqlJsonResults } from "../sparql/client.js";
import { buildProviderGraphsQuery } from "../sparql/infrastructureQueries.js";
import { ownedProviderGraphs } from "./providerGraphs.js";

const G = "http://data.europa.eu/949/graph/";

/** Rows as buildProviderGraphsQuery returns them: graph, prefix, count. */
const rows = (...r: [graph: string, prefix: string, n: number][]): SparqlJsonResults => ({
  head: { vars: ["g", "prefix", "n"] },
  results: {
    bindings: r.map(([g, prefix, n]) => ({
      g: { type: "uri", value: G + g },
      prefix: { type: "literal", value: prefix },
      n: { type: "literal", value: String(n) },
    })),
  },
});

// Measured live 2026-11-29.
const LI = rows(["0081", "AT", 1401], ["0081", "LI", 3]);
const ES = rows(["0071", "ES", 2343], ["3159", "FR", 4], ["3159", "ES", 1]);
const AT = rows(["0081", "AT", 1401], ["0081", "LI", 3], ["3782", "AT", 9], ["3023", "AT", 52]);

test("a country owns the graphs where it has the most operational points", () => {
  assert.deepEqual(ownedProviderGraphs(AT, "AT"), [`${G}0081`, `${G}3782`, `${G}3023`]);
  assert.deepEqual(ownedProviderGraphs(ES, "ES"), [`${G}0071`]);
});

test("a neighbour's graph isn't taken for a few points in it: Liechtenstein gets none of Austria's", () => {
  assert.deepEqual(ownedProviderGraphs(LI, "LI"), []);
});

test("a tie keeps the graph for both countries", () => {
  const tie = rows(["9999", "FR", 2], ["9999", "ES", 2]);
  assert.deepEqual(ownedProviderGraphs(tie, "FR"), [`${G}9999`]);
  assert.deepEqual(ownedProviderGraphs(tie, "ES"), [`${G}9999`]);
});

test("only well-formed provider graph IRIs are kept", () => {
  const bad: SparqlJsonResults = {
    head: { vars: ["g", "prefix", "n"] },
    results: {
      bindings: [
        { g: { type: "uri", value: "http://x/> } DROP ALL #" }, prefix: { type: "literal", value: "AT" }, n: { type: "literal", value: "5" } },
      ],
    },
  };
  assert.deepEqual(ownedProviderGraphs(bad, "AT"), []);
});

test("the query counts points per prefix in the graphs holding the country's, without EU border points", () => {
  const q = buildProviderGraphsQuery("EL");
  assert.match(q, /FILTER\(STRSTARTS\(\?ownUopid, "GR"\)\)/); // Greece's RINF prefix, not EL
  assert.match(q, /BIND\(SUBSTR\(\?u, 1, 2\) AS \?prefix\)/);
  assert.match(q, /FILTER\(\?prefix != "EU"\)/);
  assert.match(q, /GROUP BY \?g \?prefix$/);
});
