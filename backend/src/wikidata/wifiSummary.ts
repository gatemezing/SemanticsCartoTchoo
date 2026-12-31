import {
  WIFI_ACCESS_VALUES,
  type WifiAccess,
  type WifiCounts,
  type WifiStation,
  type WifiSummary,
  type WikidataStationInfo,
} from "@carto-rinf/shared-types";
import { type CountryInfo, uopidPrefixOf } from "../countries.js";
import { opTypeCode, opTypeLabelOfCode } from "../mapping/opType.js";
import type { SparqlBinding, SparqlJsonResults } from "../sparql/client.js";
import { wktToPoint } from "../wkt.js";
import { mapWikidataStations, matchWikidataStation, wifiAccess, type WikidataStationIndex } from "./mapping.js";
import { compactStation } from "./operationalPoints.js";

/** A station is a primary location whose operational point has one of these
 *  era:opType codes, all of which serve passengers: station (10), small
 *  station (20) and passenger stop (70). Passenger terminals (30) are left
 *  out; freight, junction and technical types are not stations. */
export const STATION_OP_TYPE_CODES: readonly string[] = ["10", "20", "70"];

const typeList = (codes: readonly string[]) => {
  const named = codes.map((c) => `“${opTypeLabelOfCode(c) ?? c}” (op-types/${c})`);
  return named.length > 1 ? `${named.slice(0, -1).join(", ")} or ${named[named.length - 1]}` : named[0];
};

export const WIFI_SUMMARY_DEFINITION =
  `A station is a RINF primary location whose operational point has era:opType ${typeList(STATION_OP_TYPE_CODES)}. ` +
  "Its Wi-Fi is the Wi-Fi access (P2848) of the Wikidata item matched to it on the map's keys: " +
  "primary location code (P12783), then ERA ID (P11631, the uopid), then UIC station code (P722) within 1 km. " +
  "Wikidata values: gratis → free, paid → paid, yes → available (cost not stated), no → none. The Wikidata " +
  "columns count items in the country (P17) that record Wi-Fi and carry one of those keys, matched or not.";

type ByValue = Map<WifiAccess, Set<string>>;

const add = (map: ByValue, value: WifiAccess, id: string) => {
  const set = map.get(value) ?? new Set<string>();
  set.add(id);
  map.set(value, set);
};
const countsOf = (byValue: ByValue): WifiCounts => {
  const counts: WifiCounts = { free: 0, paid: 0, available: 0, none: 0 };
  for (const [value, ids] of byValue) counts[value] = ids.size;
  return counts;
};

export interface CountryWifiStations {
  /** Wikidata's Wi-Fi items for the country, indexed for matching. */
  index: WikidataStationIndex;
  /** Those items by Wi-Fi value, matched or not. */
  wikidata: ByValue;
}

/** Splits the one Wikidata answer by country (P17) and indexes each part
 *  the way the map does, so matching uses the same keys and rules. */
export function partitionWifiStations(
  results: SparqlJsonResults,
  countries: readonly CountryInfo[],
): Map<string, CountryWifiStations> {
  const byQid = new Map(countries.map((c) => [c.wikidataQid, c]));
  const rows = new Map<string, SparqlBinding[]>();
  for (const b of results.results.bindings) {
    const country = byQid.get(b.country?.value.replace("http://www.wikidata.org/entity/", "") ?? "");
    if (!country) continue;
    const list = rows.get(country.code) ?? [];
    list.push(b);
    rows.set(country.code, list);
  }
  const out = new Map<string, CountryWifiStations>();
  for (const [code, bindings] of rows) {
    const country = countries.find((c) => c.code === code)!;
    const wikidata: ByValue = new Map();
    for (const b of bindings) {
      const value = wifiAccess(b.wifi?.value);
      if (value && b.station) add(wikidata, value, b.station.value);
    }
    const index = mapWikidataStations({ ...results, results: { bindings } }, uopidPrefixOf(country), country.uicCountryCode);
    out.set(code, { index, wikidata });
  }
  return out;
}

/** The codes to look up in RINF for one country: primary location codes,
 *  the codes UIC station codes imply, and ERA IDs (uopids). */
export function lookupKeys(index: WikidataStationIndex): { plCodes: string[]; uopids: string[] } {
  return { plCodes: [...index.byPlc.keys(), ...index.byUicKey.keys()], uopids: [...index.byEraId.keys()] };
}

const MATCH_RANK = { "primary-location-code": 3, "era-id": 2, "uic-station-code": 1 } as const;

/** A RINF station's match, and the station point it came through. */
export interface StationMatch {
  match: WikidataStationInfo;
  uopid: string;
  rinfUri: string;
  name?: string;
  point: GeoJSON.Point | null;
}

/** RINF stations (distinct primary location codes) and the item each one
 *  matches, from buildPrimaryLocationsByCodeQuery's rows (one per
 *  primary location and operational point). A primary location is a station
 *  when a point referencing it has a station type; its match is the
 *  strongest over those station points (its own code is the same for all;
 *  ERA IDs belong to points).
 *
 *  Only Wi-Fi items were fetched from Wikidata, so a station whose stronger
 *  key points at an item without Wi-Fi could take a weaker key's Wi-Fi item
 *  here, where the map (which indexes every item) would not. Two items
 *  claiming one station is rare, and the gap goes in that direction only. */
export function matchStations(rows: SparqlJsonResults, index: WikidataStationIndex): Map<string, StationMatch> {
  const best = new Map<string, StationMatch>();
  for (const b of rows.results.bindings) {
    const code = opTypeCode(b.opTypeURI?.value);
    if (!code || !STATION_OP_TYPE_CODES.includes(code) || !b.plCode || !b.opUopid) continue;
    const point = b.wkt ? wktToPoint(b.wkt.value) : null;
    const match = matchWikidataStation(index, {
      primaryLocationCode: b.plCode.value,
      operationalPointUopid: b.opUopid.value,
      // No position: a UIC-derived match can't be checked, so it's refused.
      point: (point?.coordinates as [number, number] | undefined) ?? [Number.NaN, Number.NaN],
    });
    if (!match) continue;
    const current = best.get(b.plCode.value);
    if (!current || MATCH_RANK[match.matchedBy] > MATCH_RANK[current.match.matchedBy]) {
      best.set(b.plCode.value, {
        match,
        uopid: b.opUopid.value,
        rinfUri: b.opX?.value ?? "",
        ...(b.opName?.value && { name: b.opName.value }),
        point,
      });
    }
  }
  return best;
}

/** RINF stations (distinct primary location codes) by the Wi-Fi of the
 *  item each one matches (see matchStations). */
export function countStationsByWifi(rows: SparqlJsonResults, index: WikidataStationIndex): ByValue {
  return byWifi(matchStations(rows, index));
}

export function byWifi(matches: ReadonlyMap<string, StationMatch>): ByValue {
  const out: ByValue = new Map();
  for (const [plCode, { match }] of matches) if (match.wifi) add(out, match.wifi, plCode);
  return out;
}

/** One country's stations whose item records this Wi-Fi, by name, for the
 *  Europe-wide list. */
export function listStations(
  matches: ReadonlyMap<string, StationMatch>,
  wifi: WifiAccess,
  country: CountryInfo,
): WifiStation[] {
  const out: WifiStation[] = [];
  for (const [plCode, m] of matches) {
    if (m.match.wifi !== wifi) continue;
    const [lon, lat] = (m.point?.coordinates ?? []) as number[];
    out.push({
      country: country.code,
      primaryLocationCode: plCode,
      uopid: m.uopid,
      name: m.name ?? m.uopid,
      rinfUri: m.rinfUri,
      ...(lon !== undefined && lat !== undefined && { lon, lat }),
      station: compactStation(m.match),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.uopid.localeCompare(b.uopid));
}

/** Every RINF country is listed, zeros included, so "none recorded" reads as
 *  such rather than as a missing row. */
export function buildWifiSummary(
  perCountry: readonly {
    country: CountryInfo;
    stations: ByValue;
    wikidata: ByValue;
    /** The country's stations with free Wi-Fi (see listStations). */
    freeStations?: readonly WifiStation[];
  }[],
  query: string,
  fetchedAt: string,
): WifiSummary {
  const stationsTotal: WifiCounts = { free: 0, paid: 0, available: 0, none: 0 };
  const wikidataTotal: ByValue = new Map();
  const rows = perCountry.map(({ country, stations, wikidata }) => {
    const counts = countsOf(stations);
    for (const v of WIFI_ACCESS_VALUES) stationsTotal[v] += counts[v];
    for (const [v, ids] of wikidata) for (const id of ids) add(wikidataTotal, v, id);
    return { code: country.code, label: country.label, stations: counts, wikidata: countsOf(wikidata) };
  });
  const recorded = (c: WifiCounts) => WIFI_ACCESS_VALUES.reduce((n, v) => n + c[v], 0);
  rows.sort(
    (a, b) =>
      b.stations.free - a.stations.free ||
      b.wikidata.free - a.wikidata.free ||
      recorded(b.wikidata) - recorded(a.wikidata) ||
      a.label.localeCompare(b.label),
  );
  const freeByCountry = new Map(perCountry.map((p) => [p.country.code, p.freeStations ?? []]));
  return {
    countries: rows,
    total: { stations: stationsTotal, wikidata: countsOf(wikidataTotal) },
    stationTypes: STATION_OP_TYPE_CODES.map((code) => ({ code, label: opTypeLabelOfCode(code) ?? code })),
    freeStations: rows.flatMap((r) => freeByCountry.get(r.code) ?? []),
    definition: WIFI_SUMMARY_DEFINITION,
    query,
    fetchedAt,
  };
}
