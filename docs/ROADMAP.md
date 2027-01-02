# Roadmap

What's left to do, what's done, and how Carto RINF compares with
[RINF Atlas](https://github.com/Matdata-eu/rinf-atlas). The README lists the
features from a user's point of view.

## Next steps

In priority order:

1. **Turn GitHub Pages on, or stop deploying to it.** The Pages deploy has
   failed on every push to `main` since at least 2026-11-22, because the
   repository has no Pages site. To turn it on: Settings → Pages → Source:
   GitHub Actions. Until that's settled, a failing deploy is expected on every
   push, and updates to the Pages actions can't be checked by a real deploy.
2. **Re-measure [WIKIDATA_LINKS.md](WIKIDATA_LINKS.md).** Its figures are from
   2026-11-28, before the fix for primary locations shared by several
   operational points: 118 stations with free Wi-Fi, France 71. On 2026-12-31
   the app counted 116, France 69. Nobody has looked into the drop yet; edits in
   Wikidata or RINF are the likely cause. Also check whether the fix explains
   the gap between France's two tables (69 free in station facts, 71 in Wi-Fi),
   and whether the map's per-country Wi-Fi list still differs from the
   Europe-wide list. The map lists operational points, while the count goes by
   primary location.
3. **Run CI on the Node version the images use.** CI and the Pages build run
   Node 22, while both Dockerfiles use `node:26-slim` and `@types/node` is on 26.
   As a result, the types allow Node 26 APIs that CI's Node 22 doesn't have.
4. **Finish the open dependency updates.**
   - `@fastify/cors` 11 needs a rebase. Its one breaking change, the default
     allowed methods, doesn't apply, because the app sets `methods: ["GET"]`.
   - The GitHub Actions majors (`setup-node`, `upload-artifact` and the three
     Pages actions) mostly move to the Node 24 runtime. CI doesn't exercise all
     of them: `upload-artifact` runs only when e2e fails, and the Pages actions
     only on a deploy.
5. **UAT environment switch.** This would let data providers check a
   submission before it reaches production. The endpoint is already
   configurable (`RINF_SPARQL_ENDPOINT`). A switch would need a per-request
   environment parameter and separate cache keys per environment, which
   roughly doubles the cache. Whether ERA's UAT endpoint is reachable hasn't
   been checked. Best done when someone asks for it.
6. **Smaller, live versions of two features that are out of scope** (ideas,
   not commitments):
   - Check the resource open in the Describe view against ERA's SHACL shapes.
     Rules that depend on neighbouring resources would only partly work.
   - Serve the per-country layers the app already caches as OGC API –
     Features, so QGIS and ArcGIS can read them. Vector tiles stay out of scope.

## Implemented

| Feature | API |
|---|---|
| Operational points, sections of line, tunnels and primary locations | `/api/operational-points`, `/api/sections-of-line`, `/api/tunnels`, `/api/primary-locations` |
| Level crossings, bridges, signals and switches, opt-in, where a provider publishes them | `/api/infrastructure/:kind` |
| Section-of-line details, and colouring by maximum speed, electrification, gauge or ETCS level | `/api/sections-of-line/detail`, `/api/section-parameters` |
| Line profile of a national line | `/api/lines`, `/api/line-profile` |
| Describe view of any IRI, with Turtle export | `/api/describe`, `/api/describe.ttl` |
| Datasets dialog. ERA's response includes submitters' names and e-mail addresses, so only an allow-list of non-personal fields is kept. | `/api/datasets` |
| Wikidata enrichment, the Wi-Fi filter, and the Europe-wide count and list of stations with free Wi-Fi. Figures: [WIKIDATA_LINKS.md](WIKIDATA_LINKS.md). | `/api/wikidata/stations`, `/api/wikidata/wifi` |
| Layer toggles, OpenRailwayMap overlay, CSV and GeoJSON export, shareable URLs, dark theme, phone layout | frontend only |
| Unit tests, and end-to-end tests (Playwright) that replay recorded API responses. Both run in CI. | `npm test`, `npm run test:e2e --workspace=frontend` |

Problems found and fixed in how the layers read RINF and Wikidata, each with
its measurements and a regression test, are listed in
[DATA_ISSUES.md](DATA_ISSUES.md).

## Compared with RINF Atlas

RINF Atlas (Matdata, MIT) and Carto RINF are both maps of ERA's RINF
register, but they are built on opposite foundations:

| | RINF Atlas | Carto RINF |
|---|---|---|
| Data access | A worker mirrors every RINF named graph (about 40 M triples for PROD) into Oxigraph, then indexes it into PostGIS. Only "describe" goes live to ERA. | Every request goes **live** to ERA's SPARQL endpoint, behind a 6-hour cache. Nothing is mirrored. |
| Stack | Python worker, FastAPI, PostGIS, nginx, TypeScript/MapLibre | Node/Fastify, React/MapLibre |
| Disk and RAM | About 21 GB of disk for PROD and UAT, 4 GB RAM | Negligible |
| Scope | Every `era:InfrastructureElement` subclass, PROD and UAT | Operational points, sections of line (with running-track parameters), tunnels, primary locations, level crossings, bridges, signals, switches; PROD |

Features that are live in RINF Atlas too, or that work on one country's data
in the browser, port directly. Those that depend on a local index of the
whole register don't; they would mean adopting RINF Atlas's mirror-and-index
design rather than adding a feature:

- **Faceted search driven by SHACL shapes** across every class
  (`shapes/*.ttl` with `atlas:facet` annotations)
- **Data-quality validation** against ERA's published SHACL shapes per
  dataset, and rings around features with issues
- **Vehicle compatibility check** (rules in SHACL, compiled to SQL over
  indexed facets)
- **OGC API – Features and vector tiles** for QGIS and ArcGIS
- **Route-based line profiles** (Dijkstra over every section in an
  environment)

If those become requirements, the better path is probably to run RINF Atlas
itself, or to use its HTTP API as a backend, rather than rebuild its index.
