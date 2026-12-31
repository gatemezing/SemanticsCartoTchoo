import type {
  FieldValue,
  PrimaryLocationOperationalPoint,
  PrimaryLocationsCollection,
} from "@carto-rinf/shared-types";
import type { SparqlJsonResults } from "../sparql/client.js";
import { distanceKm, matchWikidataStation, type WikidataStationIndex } from "../wikidata/mapping.js";
import { wktToPoint } from "../wkt.js";
import { literalFieldValue } from "./fieldValue.js";
import { opTypeCode, opTypeLabelOfCode } from "./opType.js";
import { warnSkipped } from "./skipped.js";

/** era:opType codes of points that serve passengers: station, small
 *  station, passenger terminal, passenger stop. */
const PASSENGER_OP_TYPES = new Set(["10", "20", "30", "70"]);

/** A point further than this from its primary location's own position is
 *  somewhere else, so describing it would contradict where the feature is
 *  drawn: FR09158 is drawn by Paris, and one of its two points is a yard in
 *  Moselle, 325 km away. In France (measured 2026-12-10) the points that
 *  share a primary location are within 20 km of it, or over 300 km away
 *  where a code is used for two places. */
const MAX_LINK_KM = 50;

export interface OperationalPointCandidate {
  rinfUri: string;
  uopid: string;
  name: FieldValue<string>;
  typeCode?: string;
  point: GeoJSON.Point | null;
}

const isPassenger = (c: OperationalPointCandidate) => c.typeCode !== undefined && PASSENGER_OP_TYPES.has(c.typeCode);

/** Passenger points first, then by uopid, so the choice is the same on
 *  every load. */
function byPreference(a: OperationalPointCandidate, b: OperationalPointCandidate): number {
  const passenger = Number(isPassenger(b)) - Number(isPassenger(a));
  if (passenger !== 0) return passenger;
  return a.uopid < b.uopid ? -1 : a.uopid > b.uopid ? 1 : 0;
}

/** Which of the current operational points sharing a primary location the
 *  feature describes. With its own position, points more than 50 km from
 *  it are left out (unless that leaves none); without one, points that have a
 *  position come first, since the feature is drawn at the chosen point.
 *  Then a point serving passengers wins over a junction, depot or siding,
 *  and the lowest uopid breaks a tie. */
export function chooseOperationalPoint(
  own: GeoJSON.Point | null,
  candidates: readonly OperationalPointCandidate[],
): OperationalPointCandidate | undefined {
  let pool = candidates;
  if (own) {
    const near = candidates.filter(
      (c) => !c.point || distanceKm(own.coordinates as [number, number], c.point.coordinates as [number, number]) <= MAX_LINK_KM,
    );
    if (near.length > 0) pool = near;
  } else {
    const placed = candidates.filter((c) => c.point);
    if (placed.length > 0) pool = placed;
  }
  return [...pool].sort(byPreference)[0];
}

/** Two current versions of one point (one uopid) are one point: the one
 *  with a position, then the lowest IRI. */
function isBetterVersion(a: OperationalPointCandidate, b: OperationalPointCandidate): boolean {
  if ((a.point !== null) !== (b.point !== null)) return a.point !== null;
  return a.rinfUri < b.rinfUri;
}

const typeLabel = (c: OperationalPointCandidate) => (c.typeCode ? opTypeLabelOfCode(c.typeCode) : undefined);

/** RINF's primary locations, without Wikidata (see enrichPrimaryLocations),
 *  from buildPrimaryLocationsQuery's rows: one per primary location and
 *  current operational point. */
export function mapPrimaryLocations(results: SparqlJsonResults): PrimaryLocationsCollection {
  const byPl = new Map<string, { code: string; own: GeoJSON.Point | null; ops: Map<string, OperationalPointCandidate> }>();
  for (const b of results.results.bindings) {
    let entry = byPl.get(b.pl.value);
    if (!entry) {
      entry = { code: b.plCode.value, own: null, ops: new Map() };
      byPl.set(b.pl.value, entry);
    }
    entry.own ??= b.wkt ? wktToPoint(b.wkt.value) : null;
    const candidate: OperationalPointCandidate = {
      rinfUri: b.op.value,
      uopid: b.opUopid.value,
      name: literalFieldValue(b.opName, undefined),
      typeCode: opTypeCode(b.opType?.value),
      point: b.opWkt ? wktToPoint(b.opWkt.value) : null,
    };
    const current = entry.ops.get(candidate.uopid);
    if (!current || isBetterVersion(candidate, current)) entry.ops.set(candidate.uopid, candidate);
  }

  const features: PrimaryLocationsCollection["features"] = [];
  let skipped = 0;
  for (const [rinfUri, { code, own, ops }] of byPl) {
    const candidates = [...ops.values()];
    const chosen = chooseOperationalPoint(own, candidates);
    // Own geometry first, else the chosen operational point's (see
    // buildPrimaryLocationsQuery for which providers need this).
    const geometry = own ?? chosen?.point ?? null;
    if (!chosen || !geometry) {
      skipped++;
      continue;
    }
    const others: PrimaryLocationOperationalPoint[] = candidates
      .filter((c) => c !== chosen)
      .sort(byPreference)
      .map((c) => {
        const type = typeLabel(c);
        return { uopid: c.uopid, name: c.name, rinfUri: c.rinfUri, ...(type && { type }) };
      });
    const type = typeLabel(chosen);
    features.push({
      type: "Feature",
      geometry,
      properties: {
        rinfUri,
        primaryLocationCode: code,
        operationalPointUopid: chosen.uopid,
        operationalPointName: chosen.name,
        operationalPointRinfUri: chosen.rinfUri,
        ...(type && { operationalPointType: type }),
        ...(others.length > 0 && { otherOperationalPoints: others }),
        positionFrom: own ? "primary-location" : "operational-point",
      },
    });
  }
  warnSkipped("primary locations", skipped);
  return { type: "FeatureCollection", features };
}

/** Adds each primary location's Wikidata station, when one matches. */
export function enrichPrimaryLocations(
  collection: PrimaryLocationsCollection,
  wikidata: WikidataStationIndex,
): PrimaryLocationsCollection {
  return {
    type: "FeatureCollection",
    features: collection.features.map((f) => {
      const station = matchWikidataStation(wikidata, {
        primaryLocationCode: f.properties.primaryLocationCode,
        operationalPointUopid: f.properties.operationalPointUopid,
        point: f.geometry.coordinates as [number, number],
      });
      return station ? { ...f, properties: { ...f.properties, wikidata: station } } : f;
    }),
  };
}
