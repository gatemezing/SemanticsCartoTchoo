# Wikidata links to RINF, by country and property

This page sums up how the app links RINF resources to Wikidata items, which Wikidata properties it reads, and how many links it makes in each of the 28 RINF countries.

The figures were measured on **2026-11-28** by running the backend locally against the live RINF and Wikidata SPARQL endpoints, and reading its own API: `/api/primary-locations`, `/api/operational-points`, `/api/wikidata/stations`, `/api/tunnels`, `/api/infrastructure/bridges` and `/api/wikidata/wifi`. So they come from the app's real matching rules, not from separate queries. Both sources change, so expect the numbers to drift.

## How RINF is linked to Wikidata

The app doesn't rely on links stored in either dataset. It joins them at request time, in two ways.

| RINF resource | Wikidata items | Join | Code |
|---|---|---|---|
| `era:PrimaryLocation` (and through it `era:OperationalPoint`) | Any item carrying one of the three station keys below, whatever its class | Identifier match, strongest key first: **1.** `era:primaryLocationCode` = P12783 (primary location code); **2.** `era:uopid` = P11631 (ERA ID); **3.** a UIC station code (P722) with the country's UIC prefix, whose 5-digit station number gives the primary location code (`8507000` → `CH07000`). The UIC match is accepted only within 1 km of RINF's position. | [mapping.ts](../backend/src/wikidata/mapping.ts) |
| `era:OperationalPoint` without a primary location | Same items | ERA ID (P11631) = `era:uopid` | [operationalPoints.ts](../backend/src/wikidata/operationalPoints.ts) |
| `era:Tunnel` | Railway tunnels (`wdt:P31 wd:Q1311958`) in the country | Position: the item's P625 within 300 m of RINF's geometry, and lengths (P2043 vs `era:lengthOfTunnel`) within a factor of 2 when both are known | [structures.ts](../backend/src/wikidata/structures.ts) |
| `era:Bridge` | Railway bridges (`wdt:P31 wd:Q1210334`) in the country | Position: P625 within 150 m of RINF's geometry | [structures.ts](../backend/src/wikidata/structures.ts) |

Stations are scoped by code prefix (the uopid prefix and the UIC country code in [countries.ts](../backend/src/countries.ts)), not by class or country, because station items are typed inconsistently. Tunnels and bridges are scoped by country (P17 = the country's QID).

Every link keeps the item's entity IRI (`http://www.wikidata.org/entity/Q…`). The UI shows it as `wd:Q…`.

## Wikidata properties used

### Stations ([`buildStationsQuery`](../backend/src/wikidata/queries.ts))

| Property | Label | Role in the app |
|---|---|---|
| P12783 | primary location code | Join key 1, equal to `era:primaryLocationCode` |
| P11631 | ERA ID | Join key 2, equal to `era:uopid` |
| P722 | UIC station code | Join key 3, through the country's UIC prefix, within 1 km |
| P625 | coordinate location | Distance check for UIC matches |
| P2848 | Wi-Fi access | Popup and Wi-Fi filter. Values: `wd:Q1543615` gratis → free, `wd:Q24202480` → paid, `wd:Q6452715` yes → cost not stated, `wd:Q1814990` no → none |
| P2846 | wheelchair accessibility | Popup, as the value's label |
| P1103 | number of platform tracks | Popup ("Platforms") |
| `rdfs:label` (label service) | — | Station name in the popup, in the first language of a list of 22 (English first) that has one |
| P17 | country | Europe-wide Wi-Fi count only: which country an item belongs to |

### Tunnels and bridges ([`buildStructuresQuery`](../backend/src/wikidata/queries.ts))

| Property | Label | Tunnels | Bridges | Shown as |
|---|---|:-:|:-:|---|
| P31 | instance of (`wd:Q1311958` / `wd:Q1210334`) | ✓ | ✓ | Selects the items |
| P17 | country | ✓ | ✓ | Selects the items |
| P625 | coordinate location | ✓ | ✓ | Position match |
| P2043 | length (normalised to metres) | ✓ | ✓ | Length, and the tunnel length check |
| P1619 / P571 | date of official opening / inception | ✓ | ✓ | Opened (year) |
| P2505 | carries | ✓ | ✓ | Carries |
| P177 | crosses | ✓ | ✓ | Crosses |
| P137 | operator | ✓ | ✓ | Operator |
| P1435 | heritage designation | ✓ | ✓ | Heritage |
| P18 | image | ✓ | ✓ | Photo (a link to Commons) |
| P2048 | height | | ✓ | Height |
| P1314 | number of spans | | ✓ | Spans |
| P2787 | longest span | | ✓ | Longest span |
| P186 | made from material | | ✓ | Material |

## Per-country summary

The tables below come from those endpoints. Shares are of RINF's own count.

### Stations: primary locations and operational points

| Country | Wikidata | UIC prefix | RINF primary locations | Matched | Share | on PLC (P12783) | on ERA ID (P11631) | on UIC code (P722) | Operational points matched |
|---|---|---|--:|--:|--:|--:|--:|--:|--:|
| Germany (DE) | `wd:Q183` | 80 | 9,557 | 2,789 | 29 % | 2,789 | 0 | 0 | 2,789 of 9,584 |
| France (FR) | `wd:Q142` | 87 | 7,691 | 1,652 | 21 % | 1,650 | 2 | 0 | 1,652 of 11,536 |
| Poland (PL) | `wd:Q36` | 51 | 4,211 | 294 | 7 % | 98 | 0 | 196 | 294 of 4,211 |
| Czechia (CZ) | `wd:Q213` | 54 | 3,612 | 2,832 | 78 % | 1 | 1 | 2,830 | 2,832 of 3,612 |
| Switzerland (CH) | `wd:Q39` | 85 | 3,310 | 1,846 | 56 % | 4 | 0 | 1,842 | 1,846 of 3,310 |
| Italy (IT) | `wd:Q38` | 83 | 3,199 | 2,072 | 65 % | 1 | 1 | 2,070 | 2,072 of 3,199 |
| Spain (ES) | `wd:Q29` | 71 | 2,276 | 1,488 | 65 % | 4 | 0 | 1,484 | 1,489 of 2,344 |
| Romania (RO) | `wd:Q218` | 53 | 2,174 | 161 | 7 % | 9 | 0 | 152 | 161 of 2,174 |
| Hungary (HU) | `wd:Q28` | 55 | 1,808 | 1,538 | 85 % | 1,528 | 6 | 4 | 1,538 of 1,808 |
| Austria (AT) | `wd:Q40` | 81 | 1,479 | 958 | 65 % | 47 | 1 | 910 | 958 of 1,492 |
| Belgium (BE) | `wd:Q31` | 88 | 1,304 | 494 | 38 % | 494 | 0 | 0 | 494 of 1,304 |
| Sweden (SE) | `wd:Q34` | 74 | 1,098 | 33 | 3 % | 0 | 19 | 14 | 33 of 1,107 |
| Slovakia (SK) | `wd:Q214` | 56 | 1,016 | 48 | 5 % | 3 | 0 | 45 | 48 of 1,016 |
| Finland (FI) | `wd:Q33` | 10 | 436 | 290 | 67 % | 0 | 0 | 290 | 290 of 796 |
| Portugal (PT) | `wd:Q45` | 94 | 0 | 0 | – | 0 | 0 | 0 | 0 of 783 |
| Netherlands (NL) | `wd:Q55` | 84 | 765 | 398 | 52 % | 304 | 0 | 94 | 398 of 765 |
| Croatia (HR) | `wd:Q224` | 78 | 565 | 381 | 67 % | 0 | 0 | 381 | 381 of 565 |
| Denmark (DK) | `wd:Q35` | 86 | 518 | 4 | 1 % | 4 | 0 | 0 | 4 of 518 |
| Norway (NO) | `wd:Q20` | 76 | 711 | 416 | 59 % | 30 | 0 | 386 | 416 of 727 |
| Bulgaria (BG) | `wd:Q219` | 52 | 314 | 8 | 3 % | 0 | 0 | 8 | 8 of 315 |
| Slovenia (SI) | `wd:Q215` | 79 | 294 | 33 | 11 % | 0 | 0 | 33 | 33 of 304 |
| Ireland (IE) | `wd:Q27` | 60 | 0 | 0 | – | 0 | 0 | 0 | 0 of 268 |
| Greece (EL) | `wd:Q41` | 73 | 194 | 17 | 9 % | 0 | 0 | 17 | 17 of 232 |
| Lithuania (LT) | `wd:Q37` | 24 | 0 | 0 | – | 0 | 0 | 0 | 0 of 178 |
| Estonia (EE) | `wd:Q191` | 26 | 0 | 0 | – | 0 | 0 | 0 | 0 of 100 |
| Luxembourg (LU) | `wd:Q32` | 82 | 99 | 71 | 72 % | 71 | 0 | 0 | 71 of 99 |
| Latvia (LV) ¹ | `wd:Q211` | 25 | 27 | 3 | 11 % | 3 | 0 | 0 | 3 of 28 |
| Liechtenstein (LI) | `wd:Q347` | – | 3 | 0 | 0 % | 0 | 0 | 0 | 0 of 3 |
| **All 28** | | | **46,661** | **17,826** | **38 %** | **7,040** | **30** | **10,756** | **17,827 of 52,378** |

### Station facts the popup shows (on matched primary locations)

| Country | Matched | Name (label) | Platforms (P1103) | Wheelchair access (P2846) | Wi-Fi access (P2848) |
|---|--:|--:|--:|--:|---|
| Germany | 2,789 | 2,789 | 1,415 (51 %) | 214 | 461 none, 14 free, 5 available |
| France | 1,652 | 1,652 | 348 (21 %) | 1 | 69 free |
| Poland | 294 | 294 | 43 (15 %) | 0 | – |
| Czechia | 2,832 | 2,832 | 548 (19 %) | 0 | – |
| Switzerland | 1,846 | 1,846 | 991 (54 %) | 4 | 4 free |
| Italy | 2,072 | 2,072 | 1,754 (85 %) | 8 | 1 available |
| Spain | 1,488 | 1,488 | 686 (46 %) | 19 | 1 free |
| Romania | 161 | 161 | 2 (1 %) | 0 | – |
| Hungary | 1,538 | 1,538 | 231 (15 %) | 0 | 18 free |
| Austria | 958 | 958 | 139 (15 %) | 4 | 5 free, 1 available |
| Belgium | 494 | 494 | 204 (41 %) | 0 | – |
| Sweden | 33 | 33 | 7 (21 %) | 0 | – |
| Slovakia | 48 | 48 | 8 (17 %) | 1 | – |
| Finland | 290 | 290 | 14 (5 %) | 0 | – |
| Netherlands | 398 | 398 | 369 (93 %) | 6 | – |
| Croatia | 381 | 380 | 18 (5 %) | 0 | – |
| Denmark | 4 | 4 | 3 (75 %) | 0 | – |
| Norway | 416 | 416 | 203 (49 %) | 1 | – |
| Bulgaria | 8 | 8 | 2 (25 %) | 0 | 4 free |
| Slovenia | 33 | 33 | 8 (24 %) | 0 | – |
| Greece | 17 | 17 | 2 (12 %) | 1 | – |
| Luxembourg | 71 | 71 | 58 (82 %) | 0 | 1 free |
| Latvia | 3 | 3 | 0 (0 %) | 0 | – |
| **All** | **17,826** | **17,825** | **7,053 (40 %)** | **259** | **584** |

### Wi-Fi: RINF stations by the Wi-Fi their Wikidata item records

| Country | Free | Cost not stated | No Wi-Fi | Wikidata items recording free Wi-Fi (matched or not) |
|---|--:|--:|--:|--:|
| France | 71 | 0 | 0 | 126 |
| Hungary | 18 | 0 | 0 | 18 |
| Germany | 14 | 5 | 461 | 26 |
| Austria | 5 | 1 | 0 | 5 |
| Bulgaria | 4 | 0 | 0 | 5 |
| Switzerland | 4 | 0 | 0 | 4 |
| Luxembourg | 1 | 0 | 0 | 1 |
| Spain | 1 | 0 | 0 | 1 |
| **All 28** | **118** | **6** | **461** | **186** |


### Tunnels: matched by position to Wikidata railway tunnels (`wd:Q1311958`)

| Country | RINF tunnels | Matched | Distinct items | Length (P2043) | Opened (P1619/P571) | Carries (P2505) | Crosses (P177) | Operator (P137) | Heritage (P1435) | Image (P18) |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| Germany | 1,416 | 798 (56 %) | 374 | 754 | 508 | 743 | 143 | 371 | 113 | 523 |
| France | 1,685 | 107 (6 %) | 55 | 66 | 33 | 67 | 30 | 29 | 0 | 70 |
| Poland | 33 | 13 (39 %) | 11 | 11 | 9 | 0 | 0 | 1 | 0 | 13 |
| Czechia | 164 | 150 (91 %) | 143 | 146 | 138 | 69 | 14 | 6 | 6 | 90 |
| Italy | 2,168 | 76 (4 %) | 41 | 62 | 37 | 73 | 5 | 0 | 0 | 26 |
| Spain | 1,835 | 18 (1 %) | 15 | 10 | 13 | 10 | 3 | 1 | 2 | 5 |
| Romania | 46 | 0 (0 %) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Hungary | 45 | 3 (7 %) | 1 | 3 | 3 | 0 | 0 | 0 | 0 | 3 |
| Austria | 219 | 175 (80 %) | 104 | 173 | 48 | 175 | 33 | 172 | 4 | 32 |
| Belgium | 531 | 190 (36 %) | 59 | 18 | 12 | 33 | 6 | 30 | 10 | 109 |
| Sweden | 182 | 14 (8 %) | 9 | 9 | 8 | 7 | 1 | 3 | 0 | 7 |
| Slovakia | 82 | 13 (16 %) | 9 | 8 | 6 | 5 | 0 | 1 | 0 | 12 |
| Netherlands | 92 | 47 (51 %) | 12 | 3 | 16 | 20 | 11 | 5 | 0 | 47 |
| Denmark | 18 | 4 (22 %) | 2 | 4 | 4 | 4 | 0 | 0 | 0 | 4 |
| Norway | 1,022 | 86 (8 %) | 84 | 85 | 64 | 86 | 1 | 11 | 0 | 20 |
| Bulgaria | 145 | 1 (1 %) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Slovenia | 243 | 1 (0 %) | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 1 |
| Ireland | 13 | 2 (15 %) | 2 | 1 | 0 | 0 | 0 | 1 | 0 | 1 |
| Greece | 139 | 2 (1 %) | 1 | 2 | 2 | 2 | 2 | 0 | 0 | 0 |
| Luxembourg | 22 | 4 (18 %) | 4 | 3 | 2 | 3 | 0 | 1 | 0 | 4 |
| **All** | **10,100** | **1,704 (17 %)** | **928** | **1,359** | **904** | **1,298** | **250** | **632** | **136** | **967** |

### Bridges: matched by position to Wikidata railway bridges (`wd:Q1210334`)

| Country | RINF bridges | Matched | Distinct items | Length (P2043) | Opened (P1619/P571) | Carries (P2505) | Crosses (P177) | Operator (P137) | Heritage (P1435) | Image (P18) | Height (P2048) | Spans (P1314) | Longest span (P2787) | Material (P186) |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| Norway | 2,566 | 36 (1 %) | 28 | 34 | 19 | 36 | 34 | 0 | 1 | 24 | 2 | 5 | 6 | 23 |
| Greece | 1,105 | 4 (0 %) | 4 | 1 | 3 | 2 | 3 | 0 | 1 | 2 | 0 | 0 | 0 | 0 |
| **All** | **3,671** | **40 (1 %)** | **32** | **35** | **22** | **38** | **37** | **0** | **2** | **26** | **2** | **5** | **6** | **23** |

¹ The backend's call to Wikidata for Latvia failed twice during the run. Latvia's row was computed with the app's own matching code on the same query run through `curl`. Wikidata has 188 items with a Latvian station key, almost all of them a UIC code starting with 25. None of those UIC codes matches a Latvian primary location under the app's rule, so only the 3 primary location code matches count.

The station-facts table counts every matched primary location. The Wi-Fi table counts stations only: distinct primary locations whose operational point has `era:opType` station, small station or passenger stop. The two use different queries and definitions, so they differ slightly: France has 69 matched primary locations with free Wi-Fi, and 71 stations. One Italian item records Wi-Fi without a stated cost but matches no station, so Italy isn't in the Wi-Fi table. No item records paid Wi-Fi.

## What stands out

- **Coverage depends on which key the country's Wikidata items carry.** Germany, France, Belgium, Hungary and Luxembourg match almost only on the primary location code (P12783). Czechia, Switzerland, Italy, Spain, Austria, Finland, Croatia and Norway match almost only on the UIC code (P722). The ERA ID (P11631) adds 30 matches in all.
- **No match is possible for Portugal, Ireland, Lithuania and Estonia.** RINF has no primary locations for them, and no Wikidata ERA ID matches one of their operational points.
- **Denmark (1 %), Sweden (3 %), Bulgaria (3 %), Slovakia (5 %), Poland and Romania (7 %) are weakly linked.** Few of their primary locations find an item on any of the three keys.
- **Stations with recorded Wi-Fi are in only 8 countries.** France holds 71 of the 118 stations with free Wi-Fi. Germany's 461 "no Wi-Fi" stations account for all the "no Wi-Fi" values.
- **Tunnel matches are strongest in Czechia (91 %), Austria (80 %) and Germany (56 %).** Italy and Spain have about 2,000 RINF tunnels each but match under 5 %.
- **Only Norway and Greece publish bridges in RINF**, and fewer than 1 in 50 of them match.
- **Several RINF records can match one item**, for example one record per tube or track: the 1,704 matched tunnel records point to 928 distinct items.

### Gaps found while measuring

- **Liechtenstein showed Austria's tunnels (fixed).** Tunnels and other infrastructure are scoped by the infrastructure manager's named graph ([providerGraphs.ts](../backend/src/routes/providerGraphs.ts)). Liechtenstein's line is run by ÖBB, so on 2026-11-28 its tunnel layer returned all 219 Austrian tunnels (the first is near Vienna). Since [#26](https://github.com/gatemezing/SemanticsCartoTchoo/pull/26), a graph belongs only to the country with most of its operational points: ÖBB's holds 1,401 Austrian points and 3 in Liechtenstein (measured 2026-11-29), so Liechtenstein has no tunnel layer. The tunnels table leaves it out, and its total drops from 10,319 to 10,100. This was a bug in the RINF layer, not in the Wikidata links.
- **A Wikidata failure looked like zero (fixed).** When a Wikidata call failed, enrichment degraded silently to "no match" for 5 minutes ([service.ts](../backend/src/wikidata/service.ts)), so a reader couldn't tell a failed call from a real zero. Here, Latvia read 0 matches until it was checked by hand. Now a layer that came without its Wikidata facts says so: its response carries `wikidata: "unavailable"`, the map shows a notice, and `/api/wikidata/stations` answers 503.

## Free Wi-Fi in one federated query

The app counts stations with free Wi-Fi in steps: one Wikidata query, one RINF query per country, then matching in code ([wifiSummary.ts](../backend/src/wikidata/wifiSummary.ts)). The query below is a cross-check that does most of it in one request. Run it on [Wikidata's query service](https://query.wikidata.org/): it reads RINF through `SERVICE`. It uses the app's station definition (`era:opType` 10, 20 or 70) and its first two join keys.

```sparql
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX era: <http://data.europa.eu/949/>
SELECT (COUNT(DISTINCT ?pl) AS ?stationsWithFreeWifi) WHERE {
  VALUES ?country { wd:Q183 wd:Q142 wd:Q36 wd:Q213 wd:Q39 wd:Q38 wd:Q29 wd:Q218 wd:Q28 wd:Q40 wd:Q31 wd:Q34 wd:Q214 wd:Q33
                    wd:Q45 wd:Q55 wd:Q224 wd:Q35 wd:Q20 wd:Q219 wd:Q215 wd:Q27 wd:Q41 wd:Q37 wd:Q191 wd:Q32 wd:Q211 wd:Q347 }
  {
    # Join key 1: primary location code (P12783) = era:primaryLocationCode
    ?item wdt:P17 ?country ; wdt:P2848 wd:Q1543615 ; wdt:P12783 ?plc .
    SERVICE <https://graph.data.era.europa.eu/repositories/rinf-plus> {
      ?pl era:primaryLocationCode ?plc .
      ?op era:primaryLocation ?pl ; a era:OperationalPoint ; era:opType ?t .
      FILTER(REGEX(STR(?t), "/op-types/(OperationalPointTypes/)?(10|20|70)$"))
    }
  } UNION {
    # Join key 2: ERA ID (P11631) = era:uopid
    ?item wdt:P17 ?country ; wdt:P2848 wd:Q1543615 ; wdt:P11631 ?eraId .
    SERVICE <https://graph.data.era.europa.eu/repositories/rinf-plus> {
      ?op era:uopid ?eraId ; era:primaryLocation ?pl ; a era:OperationalPoint ; era:opType ?t .
      FILTER(REGEX(STR(?t), "/op-types/(OperationalPointTypes/)?(10|20|70)$"))
    }
  }
}
```

On **2026-12-08** it returned **108** stations in about 10 s, against the app's 118 (grouped by `?country` for this table):

| Country | App (2026-11-28) | Federated query (2026-12-08) |
|---|--:|--:|
| France | 71 | 71 |
| Hungary | 18 | 18 |
| Germany | 14 | 14 |
| Austria | 5 | 3 |
| Switzerland | 4 | 1 |
| Bulgaria | 4 | 0 |
| Luxembourg | 1 | 1 |
| Spain | 1 | 0 |
| **All** | **118** | **108** |

The whole gap is in Austria, Switzerland, Bulgaria and Spain, where most stations match on the UIC code (see the stations table above). The query leaves out three of the app's rules:

- **The UIC station code (P722).** That match needs the country's UIC prefix and a check that the item lies within 1 km of RINF's position, which is hard to write across two endpoints.
- **The current-validity filter on RINF.**
- **The strongest key per station.** Here a station counts if either key leads to an item with free Wi-Fi. The app uses only the item of the strongest key.

**Run it on Wikidata, not on ERA.** The ERA endpoint (GraphDB) supports `SERVICE` too, but Wikidata refuses its calls for lacking a proper User-Agent ([T400119](https://phabricator.wikimedia.org/T400119)). From ERA, the same count works against QLever's copy of Wikidata (`https://qlever.dev/api/wikidata`) and also gives 108, but that copy isn't the live data. All three behaviours were tested on 2026-12-08.

## Re-running the measurement

Start the backend (`npm run dev:backend`), then for each country code read the endpoints listed at the top and count `properties.wikidata` on each feature, grouped by `matchedBy`. Run the countries one at a time, because Wikidata's query service rate-limits hard. Don't trust a zero from a response that carries `wikidata: "unavailable"`: Wikidata didn't answer, so read it again after 5 minutes.
