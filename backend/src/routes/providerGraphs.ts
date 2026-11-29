import { datasetCache } from "../cache/ttlCache.js";
import { runSparqlSelect, type SparqlJsonResults } from "../sparql/client.js";
import { buildProviderGraphsQuery } from "../sparql/infrastructureQueries.js";
import { uopidPrefixFor } from "../sparql/queries.js";

const PROVIDER_GRAPH = /^http:\/\/data\.europa\.eu\/949\/graph\/[A-Za-z0-9]{2,8}$/;

/** The graphs a country owns, from buildProviderGraphsQuery's counts: those
 *  where its uopid prefix has the most operational points. A tie keeps the
 *  graph for each tied country.
 *
 *  An infrastructure manager's graph can hold a neighbour's points too.
 *  ÖBB's (graph/0081) holds Austria's 1,401 and Liechtenstein's 3; graph/
 *  3159 holds 4 French points and 1 Spanish (measured 2026-11-29). Tunnels,
 *  level crossings and switches in those graphs carry no era:inCountry, so
 *  taking a graph for a minority share took all of it: Liechtenstein showed
 *  Austria's 219 tunnels, none of which is within 500 m of its line. A
 *  country whose points all sit in a neighbour's graph (Liechtenstein) now
 *  gets no infrastructure layers; the few features on its line stay on the
 *  owner's layer.
 *
 *  IRIs come back from upstream, so only well-formed provider-graph IRIs
 *  are kept: the query builders interpolate them. */
export function ownedProviderGraphs(results: SparqlJsonResults, prefix: string): string[] {
  const counts = new Map<string, Map<string, number>>();
  for (const b of results.results.bindings) {
    const g = b.g?.value ?? "";
    const p = b.prefix?.value;
    const n = Number(b.n?.value);
    if (!PROVIDER_GRAPH.test(g) || !p || !Number.isFinite(n)) continue;
    const byPrefix = counts.get(g) ?? new Map<string, number>();
    byPrefix.set(p, n);
    counts.set(g, byPrefix);
  }
  return [...counts]
    .filter(([, byPrefix]) => {
      const own = byPrefix.get(prefix) ?? 0;
      return own > 0 && own === Math.max(...byPrefix.values());
    })
    .map(([g]) => g);
}

/** A country's infrastructure managers' named graphs: how every class
 *  other than operational points and sections is scoped to a country,
 *  since era:inCountry is missing on many of them (all Austrian level
 *  crossings; 5,700+ tunnels, see buildTunnelsQuery). Only the graphs the
 *  country owns (see ownedProviderGraphs). */
export function providerGraphsFor(countryCode: string): Promise<string[]> {
  return datasetCache.getOrLoad(`provider-graphs:${countryCode}`, async () =>
    ownedProviderGraphs(
      await runSparqlSelect(buildProviderGraphsQuery(countryCode)),
      uopidPrefixFor(countryCode),
    ),
  );
}
