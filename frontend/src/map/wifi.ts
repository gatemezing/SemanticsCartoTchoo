import type {
  FieldValue,
  OperationalPointWikidata,
  OperationalPointWikidataMap,
  WifiAccess,
} from "@carto-rinf/shared-types";

/** What the Wi-Fi filter keys on: the Wi-Fi access recorded in Wikidata for
 *  the station matched to a point, or "no-data" when no station matched or
 *  the station records none. The two are told apart in the counts
 *  (`matched`), not on the map. */
export type WifiKey = WifiAccess | "no-data";

export const WIFI_KEYS: readonly WifiKey[] = ["free", "paid", "available", "none", "no-data"];

export const WIFI_LABELS: Record<WifiKey, string> = {
  free: "Free Wi-Fi",
  paid: "Paid Wi-Fi",
  available: "Wi-Fi, cost not stated",
  none: "No Wi-Fi",
  "no-data": "No Wi-Fi data",
};

export function isWifiKey(value: string | null | undefined): value is WifiKey {
  return (WIFI_KEYS as readonly string[]).includes(value ?? "");
}

export function wifiKeyOf(uopid: string, stations: OperationalPointWikidataMap | undefined): WifiKey {
  return stations?.[uopid]?.wifi ?? "no-data";
}

/** Adds the flat `wifiKey` property a MapLibre filter can read (nested
 *  objects reach MapLibre as JSON strings). */
export function withWifiKey<P extends { uopid: string }>(
  collection: GeoJSON.FeatureCollection<GeoJSON.Point, P>,
  stations: OperationalPointWikidataMap | undefined,
): GeoJSON.FeatureCollection<GeoJSON.Point, P & { wifiKey: WifiKey }> {
  return {
    type: "FeatureCollection",
    features: collection.features.map((f) => ({
      ...f,
      properties: { ...f.properties, wifiKey: wifiKeyOf(f.properties.uopid, stations) },
    })),
  };
}

/** A MapLibre filter keeping only points with this Wi-Fi key; null keeps all. */
export function wifiFilterExpression(wifi: WifiKey | null): unknown[] {
  return wifi ? ["==", ["get", "wifiKey"], wifi] : ["boolean", true];
}

/** The halo around the points a Wi-Fi filter keeps. Pink, because gold
 *  already means "primary location matched to Wikidata" on the map, and
 *  purple "primary location". */
export const WIFI_HIGHLIGHT_COLOR = "#db2777";

/** Whether a filter picks out points with a Wikidata station to link:
 *  every key but "no-data". */
export function isRecordedWifi(wifi: WifiKey | null): wifi is WifiAccess {
  return wifi !== null && wifi !== "no-data";
}

/** The points ringed on the map while filtering: those of the filter, when
 *  it picks out Wikidata stations. "No Wi-Fi data" covers most points, so
 *  ringing them all would highlight nothing. */
export function wifiHighlightExpression(wifi: WifiKey | null): unknown[] {
  return isRecordedWifi(wifi) ? ["==", ["get", "wifiKey"], wifi] : ["boolean", false];
}

/** One point listed under a Wi-Fi filter, with what its row links to. */
export interface WifiStationEntry {
  uopid: string;
  /** RINF's name for the point, else its uopid. */
  name: string;
  /** The operational point's RINF IRI, for its describe page. */
  rinfUri: string;
  lon: number;
  lat: number;
  station: OperationalPointWikidata;
}

/** The points whose matched Wikidata station records this Wi-Fi, once each,
 *  by name: the same points the filter leaves on the map and the legend
 *  counts. Empty for "no-data", which has no station to link. */
export function wifiStations(
  points: GeoJSON.FeatureCollection<GeoJSON.Point, { uopid: string; rinfUri: string; name: FieldValue<string> }>,
  stations: OperationalPointWikidataMap | undefined,
  wifi: WifiKey | null,
): WifiStationEntry[] {
  if (!isRecordedWifi(wifi) || !stations) return [];
  const seen = new Set<string>();
  const out: WifiStationEntry[] = [];
  for (const f of points.features) {
    const { uopid, rinfUri, name } = f.properties;
    const station = stations[uopid];
    if (seen.has(uopid) || station?.wifi !== wifi) continue;
    seen.add(uopid);
    const [lon, lat] = f.geometry.coordinates;
    out.push({ uopid, name: name.status === "value" ? name.value : uopid, rinfUri, lon, lat, station });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.uopid.localeCompare(b.uopid));
}

/** [west, south, east, north] around the listed points; null for none. */
export function boundsOfStations(entries: readonly WifiStationEntry[]): [number, number, number, number] | null {
  if (entries.length === 0) return null;
  const lons = entries.map((e) => e.lon);
  const lats = entries.map((e) => e.lat);
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}

export interface WifiTally {
  counts: Record<WifiKey, number>;
  /** Points matched to a Wikidata station, whether or not it records Wi-Fi. */
  matched: number;
  total: number;
}

/** Counts a country's operational points by Wi-Fi key. Each point counts
 *  once, however many primary locations it has. */
export function tallyWifi(
  points: GeoJSON.FeatureCollection<GeoJSON.Point, { uopid: string }>,
  stations: OperationalPointWikidataMap | undefined,
): WifiTally {
  const counts = Object.fromEntries(WIFI_KEYS.map((k) => [k, 0])) as Record<WifiKey, number>;
  let matched = 0;
  const seen = new Set<string>();
  for (const f of points.features) {
    const uopid = f.properties.uopid;
    if (seen.has(uopid)) continue;
    seen.add(uopid);
    counts[wifiKeyOf(uopid, stations)]++;
    if (stations?.[uopid]) matched++;
  }
  return { counts, matched, total: seen.size };
}
