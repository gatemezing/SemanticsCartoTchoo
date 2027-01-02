/**
 * Shared between backend and frontend. A field pulled from RINF is never a
 * bare `null`/`undefined` — the three states below must all be handled
 * explicitly by the UI, since "missing" means different things in RINF.
 */
export type FieldValue<T> =
  | { status: "value"; value: T }
  /** The triple is simply absent from the graph — not collected/known. */
  | { status: "not_available_in_rinf" }
  /** The source data explicitly states this property doesn't apply
   *  (an `era:notApplicable` triple naming this property). */
  | { status: "not_applicable" };

/** A dereferenceable RINF/ERA (or EU Publications Office) URI, with a
 *  human-readable label when one is known (e.g. a SKOS prefLabel). */
export interface RinfLink {
  uri: string;
  label?: string;
  /** Set when the data provider published its own concept for this value
   *  instead of ERA's (e.g. Croatia's operational point types), and `label`
   *  was replaced by ERA's label for the same code. */
  providerConcept?: true;
  /** The provider's own label, as published, when it was replaced. */
  providerLabel?: string;
}

/** One entry in the country registry served by GET /api/countries — see
 *  backend/src/countries.ts for how each field was derived/verified. */
export interface CountryInfo {
  /** The RINF uopid prefix (note: Greece is "EL" here, RINF's own usage,
   *  not the ISO2 "GR" most other systems use). */
  code: string;
  label: string;
  iso3: string;
  wikidataQid: string;
  defaultViewport: { lat: number; lon: number; zoom: number };
  /** How to pick one version of an entity when RINF's temporal versioning
   *  offers more than one for the same identity — see queries.ts `validNow`.
   *  "range" (default when absent): the version whose validity window
   *  contains today. "annual-begin": the version whose validity *begins*
   *  in the current calendar year — needed for Germany, confirmed live to
   *  submit overlapping multi-year windows (e.g. 2025-01-01..2026-12-31
   *  alongside 2026-01-01..2027-12-31 for the same identity) that "range"
   *  can't disambiguate since both contain today; picking by begin-year
   *  resolves it because at most one candidate begins in the current year.
   *  Not the default because it would wrongly exclude countries (e.g.
   *  France) whose validity windows are long-lived and don't begin in the
   *  current year at all. */
  validityStrategy?: "range" | "annual-begin";
  /** The uopid prefix of this country's operational points, when it
   *  differs from `code`. Greece: the registry code is "EL" (as in ERA's
   *  dataset explorer and the EU's own country codes), but its uopids in
   *  RINF start with "GR" (confirmed live 2026-10: 253 uopids, none with
   *  "EL" — which had left the Greek map empty). */
  uopidPrefix?: string;
  /** The first two digits of this country's UIC station codes (Wikidata
   *  P722), used to match Wikidata stations that have no primary location
   *  code. Verified live 2026-11: one prefix covers 98–100% of each
   *  country's Wikidata station codes. Absent for Liechtenstein, whose
   *  stations carry Austria's 81. */
  uicCountryCode?: string;
}

export interface OperationalPointProperties {
  /** era:uopid — country code + alphanumeric operational point code. */
  uopid: string;
  /** The RINF graph subject URI for this operational point — i.e. the
   *  subject of its `era:canonicalURI` triple, not that triple's object.
   *  This is the resource that actually carries the record's data in the
   *  knowledge graph and is what dereferences to the RINF web page. */
  rinfUri: string;
  name: FieldValue<string>;
  opType: FieldValue<RinfLink>;
  country: FieldValue<RinfLink>;
}

export type OperationalPointFeature = GeoJSON.Feature<
  GeoJSON.Point,
  OperationalPointProperties
>;

export type OperationalPointsCollection = GeoJSON.FeatureCollection<
  GeoJSON.Point,
  OperationalPointProperties
>;

export interface SectionOfLineProperties {
  /** The section's own RINF graph subject — what the Describe view
   *  starts from when a section is clicked. */
  rinfUri: string;
  opStartUopid: string;
  opEndUopid: string;
  opStartName: FieldValue<string>;
  opEndName: FieldValue<string>;
  /** True when the geometry is just the straight line between the two
   *  endpoints (two vertices) rather than a real track polyline. Varies by
   *  provider: Luxembourg's sections, for instance, carry the real alignment
   *  (one has 123 vertices). The UI must render this fact, not hide it. */
  geometryIsApproximate: boolean;
}

/** Usually one LineString; a MultiLineString when a provider gives the
 *  section in several parts (e.g. some Norwegian geometry). */
export type SectionOfLineFeature = GeoJSON.Feature<
  GeoJSON.LineString | GeoJSON.MultiLineString,
  SectionOfLineProperties
>;

export type SectionOfLineCollection = GeoJSON.FeatureCollection<
  GeoJSON.LineString | GeoJSON.MultiLineString,
  SectionOfLineProperties
>;

export interface TunnelProperties {
  rinfUri: string;
  name: FieldValue<string>;
  lengthMetres: FieldValue<number>;
  /** The Wikidata railway tunnel at this position, when there is one. */
  wikidata?: WikidataStructureInfo;
}

/** A Wikidata railway tunnel (Q1311958) or bridge (Q1210334) matched to a
 *  RINF one. They share no identifier, so the match is by position: the
 *  item's coordinates (P625) within a few hundred metres of RINF's
 *  geometry, and, when both give a length, lengths within a factor of 2.
 *  Every fact is optional, absent when Wikidata doesn't have it. Lengths
 *  are normalised to metres by Wikidata itself. */
export interface WikidataStructureInfo {
  qid: string;
  /** The canonical entity IRI, http://www.wikidata.org/entity/Q… */
  sourceUrl: string;
  label?: string;
  lengthMetres?: number;
  heightMetres?: number;
  /** Number of spans (P1314). */
  spans?: number;
  longestSpanMetres?: number;
  /** Year of official opening (P1619), else of inception (P571). */
  opened?: string;
  /** What it carries (P2505), usually the railway line. */
  carries?: string[];
  /** What it crosses (P177): a river, road, mountain… */
  crosses?: string[];
  operator?: string;
  heritage?: string;
  material?: string;
  /** The image's Commons IRI as Wikidata's RDF gives it
   *  (http://commons.wikimedia.org/wiki/Special:FilePath/…). Linked, not
   *  embedded: each file has its own licence, shown on Commons. */
  image?: string;
  matchedBy: "position";
  /** Metres between the item's coordinates and RINF's geometry. */
  distanceMetres: number;
}

export type TunnelFeature = GeoJSON.Feature<
  GeoJSON.LineString | GeoJSON.MultiLineString,
  TunnelProperties
>;

export type TunnelsCollection = GeoJSON.FeatureCollection<
  GeoJSON.LineString | GeoJSON.MultiLineString,
  TunnelProperties
>;

/** Deliberately NOT a FieldValue-shaped type: Wikidata enrichment isn't a
 *  RINF completeness contract (it's a different, optional, third-party
 *  source), so it doesn't borrow the "not_applicable / not_available_in_rinf"
 *  vocabulary. Every field is optional and simply absent when Wikidata
 *  doesn't have it; `sourceUrl` is mandatory whenever this object exists at
 *  all, since showing any Wikidata-sourced fact without a way to trace it
 *  back to Wikidata is the one thing this feature must never do. */
/** A station's Wi-Fi access in Wikidata (P2848): "available" is Wikidata's
 *  "yes", with no cost stated. */
export type WifiAccess = "free" | "paid" | "available" | "none";
export const WIFI_ACCESS_VALUES: readonly WifiAccess[] = ["free", "paid", "available", "none"];

/** The Wikidata station matched to one operational point: through one of
 *  its primary locations (any of the three keys), or directly by its ERA ID
 *  when it has none. When several match, the one recording Wi-Fi wins. */
export interface OperationalPointWikidata {
  qid: string;
  label?: string;
  wifi?: WifiAccess;
  matchedBy: WikidataStationInfo["matchedBy"];
  matchedValue: string;
}

/** GET /api/wikidata/stations?country=XX: keyed by uopid. Points without a
 *  match are absent. */
export type OperationalPointWikidataMap = Record<string, OperationalPointWikidata>;

/** Counts of stations by Wi-Fi access. */
export type WifiCounts = Record<WifiAccess, number>;

/** GET /api/wikidata/wifi: the RINF stations whose Wikidata item records
 *  Wi-Fi access, per country. A station is a primary location whose
 *  operational point has a station era:opType (see `stationTypes`); its
 *  Wi-Fi is that of the Wikidata item matched to it, on the map's keys. */
/** A station counted in the Europe-wide Wi-Fi count, for its list. */
export interface WifiStation {
  /** Registry code of its country ("FR"), as in WifiSummary.countries. */
  country: string;
  primaryLocationCode: string;
  /** The station point the count matched: an operational point of a
   *  station type (see WifiSummary.stationTypes) with this primary
   *  location. */
  uopid: string;
  /** RINF's English name for that point, else its uopid. */
  name: string;
  /** The point's RINF IRI, for its describe page. */
  rinfUri: string;
  /** The primary location's position, else the point's; absent when RINF
   *  gives neither. */
  lon?: number;
  lat?: number;
  /** The Wikidata item it's matched to, which records the Wi-Fi. */
  station: OperationalPointWikidata;
}

export interface WifiSummary {
  countries: {
    code: string;
    label: string;
    /** RINF stations (distinct primary location codes) by Wi-Fi access. */
    stations: WifiCounts;
    /** Wikidata items in the country (P17) recording Wi-Fi and carrying a
     *  station key, matched to RINF or not: the gap shows what's unmatched. */
    wikidata: WifiCounts;
  }[];
  /** Stations summed over countries; Wikidata items counted once even when
   *  in two countries (a border station). */
  total: { stations: WifiCounts; wikidata: WifiCounts };
  /** The era:opType concepts counted as stations, by ERA code ("10"). */
  stationTypes: { code: string; label: string }[];
  /** The stations counted with free Wi-Fi (as many as total.stations.free),
   *  by country in the order of `countries`, then by name. */
  freeStations: WifiStation[];
  definition: string;
  /** The SPARQL sent to Wikidata, so anyone can re-run it. */
  query: string;
  fetchedAt: string;
}

export interface WikidataStationInfo {
  qid: string;
  label?: string;
  /** e.g. "wheelchair accessible", "wheelchair accessible with help",
   *  "wheelchair inaccessible" (wdt:P2846, label-resolved). */
  wheelchairAccessibility?: string;
  /** Wi-Fi access (P2848), from its value item: Q1543615 "gratis" → "free",
   *  Q24202480 → "paid", Q6452715 "yes" → "available" (cost not stated),
   *  Q1814990 "no" → "none". Measured 2026-11 on stations with a PLC or
   *  UIC code: 828 none, 184 free, 15 available, 1 paid. */
  wifi?: WifiAccess;
  platformCount?: number;
  /** How the station was matched, strongest key first:
   *  - "primary-location-code": Wikidata's PLC (P12783) equals the code.
   *  - "era-id": Wikidata's ERA ID (P11631), which is a uopid, equals the
   *    operational point's.
   *  - "uic-station-code": a UIC station code (P722) whose station number
   *    equals the code's. In some countries (CH, HU, AT, CZ, IT, ES…) the
   *    code is the country prefix plus that number, but not in all (DE, FR,
   *    BE, DK), so this match is accepted only when Wikidata's coordinates
   *    are within 1 km of RINF's position. */
  matchedBy: "primary-location-code" | "era-id" | "uic-station-code";
  /** The Wikidata value matched on, e.g. "CH07000", "HU5507013" or
   *  "8507000". */
  matchedValue: string;
  /** The item's canonical entity IRI (`http://www.wikidata.org/entity/Q…`),
   *  as Wikidata's query service returns it. It's not the /wiki/ page URL.
   *  Wikidata redirects a browser that follows the IRI to that page. */
  sourceUrl: string;
}

/** era:PrimaryLocation — a distinct RINF entity (e.g. a commercial/ticketing
 *  location code) attached to an OperationalPoint via era:primaryLocation.
 *  An operational point can have zero, one, or several of these; each one
 *  is rendered as its own feature and always carries a reference back to
 *  the operational point it belongs to. */
/** A current operational point that has a given primary location. */
export interface PrimaryLocationOperationalPoint {
  uopid: string;
  name: FieldValue<string>;
  rinfUri: string;
  /** ERA's label of its era:opType ("station", "junction"), when RINF
   *  gives one. */
  type?: string;
}

export interface PrimaryLocationProperties {
  rinfUri: string;
  primaryLocationCode: string;
  /** The operational point this feature describes. When several share the
   *  primary location, it's the one serving passengers (station, small
   *  station, passenger terminal or stop), else the lowest uopid, among
   *  those within 50 km of the location's own position when it has one
   *  (see mapPrimaryLocations). */
  operationalPointUopid: string;
  operationalPointName: FieldValue<string>;
  operationalPointRinfUri: string;
  /** ERA's label of that point's era:opType, when RINF gives one. */
  operationalPointType?: string;
  /** The other current operational points that have this primary
   *  location, when there are any: a station often shares one with its
   *  junctions or depot (445 primary locations in France, measured
   *  2026-12-10). */
  otherOperationalPoints?: PrimaryLocationOperationalPoint[];
  /** Where the point comes from. Several providers (CH, HU, SE, ES) give
   *  primary locations no geometry of their own, so these are placed at
   *  their operational point, and the popup says so. */
  positionFrom: "primary-location" | "operational-point";
  /** Present only when era:primaryLocationCode has a matching Wikidata
   *  station (joined on Wikidata's PLC property, wdt:P12783) — absent, not
   *  "not available", when there's no match (see WikidataStationInfo). */
  wikidata?: WikidataStationInfo;
}

export type PrimaryLocationFeature = GeoJSON.Feature<
  GeoJSON.Point,
  PrimaryLocationProperties
>;

export type PrimaryLocationsCollection = GeoJSON.FeatureCollection<
  GeoJSON.Point,
  PrimaryLocationProperties
>;

/** Full attribute set for one operational point, served by the detail
 *  endpoint — richer than OperationalPointProperties, which only carries
 *  what the map layer needs to render/style a point. */
export interface OperationalPointDetail {
  uopid: string;
  rinfUri: string;
  name: FieldValue<string>;
  opType: FieldValue<RinfLink>;
  country: FieldValue<RinfLink>;
  validityPeriod: FieldValue<string>;
  /** Count of era:hasPart sub-elements (sidings, platforms, etc). */
  partsCount: FieldValue<number>;
  /** era:primaryLocationCode values via era:primaryLocation, if any. */
  primaryLocationCodes: FieldValue<string[]>;
}

/** One RDF term as returned by the SPARQL JSON results format, plus a
 *  human-readable label when the graph has one (skos:prefLabel or
 *  rdfs:label, English or untagged). */
export interface RdfTermDto {
  type: "uri" | "literal" | "bnode";
  value: string;
  datatype?: string;
  lang?: string;
  label?: string;
}

/** One triple around the described resource: `node` is the object for
 *  outgoing triples (`<iri> ?p ?node`) and the subject for incoming ones
 *  (`?node ?p <iri>`). */
export interface DescribedTriple {
  predicate: RinfLink;
  node: RdfTermDto;
}

/** Served by GET /api/describe — the raw graph neighbourhood of any IRI,
 *  fetched live, so users can follow links beyond the fields the map's
 *  own typed DTOs pick out. */
export interface DescribeResult {
  iri: string;
  direction: "out" | "in";
  triples: DescribedTriple[];
  /** True when the endpoint had more triples than the server-side cap,
   *  so the UI can say the list is incomplete rather than imply it isn't. */
  truncated: boolean;
}

/** One published RINF dataset (the latest per infrastructure manager), as
 *  listed by ERA's dataset explorer API — trimmed to non-personal fields
 *  (the upstream response also carries submitter contact details, which
 *  this app deliberately never forwards). */
export interface RinfDataset {
  id: string;
  fileName: string;
  /** e.g. "RDF_FULL", "XML_FULL", "RDF_PARTIAL_MERGE". */
  type: string;
  status: string;
  sizeBytes: number | null;
  /** ISO 8601 timestamp, or null when the explorer doesn't report one. */
  publishedAt: string | null;
  imCode: string;
  imName: string;
  /** RINF country code (same convention as CountryInfo.code, e.g. "EL"). */
  countryCode: string;
  countryName: string;
}

/** Infrastructure classes served as optional map layers by
 *  GET /api/infrastructure/:kind. RINF only has these for a few countries
 *  (surveyed 2026-10: AT, NO, EL, LT), so an empty collection is a normal
 *  answer, not an error. */
export const INFRASTRUCTURE_KINDS = [
  "level-crossings",
  "bridges",
  "signals",
  "switches",
] as const;
export type InfrastructureKind = (typeof INFRASTRUCTURE_KINDS)[number];

export interface InfrastructureProperties {
  rinfUri: string;
  kind: InfrastructureKind;
  label: FieldValue<string>;
  /** Class-specific type, where RINF has one (era:signalType). */
  subtype?: FieldValue<RinfLink>;
  /** Bridges only: the Wikidata railway bridge at this position. */
  wikidata?: WikidataStructureInfo;
}

/** Geometry varies by provider: points, lines (bridges), polygons
 *  (Austrian switches and level crossings), or collections of these. */
export type InfrastructureCollection = GeoJSON.FeatureCollection<
  GeoJSON.Geometry,
  InfrastructureProperties
>;

/** Running-track parameters that can be rolled up per section of line —
 *  for colouring the map and for the line profile. */
export const TRACK_PARAMETERS = [
  "maxSpeed",
  "electrification",
  "gauge",
  "etcsLevel",
] as const;
export type TrackParameterId = (typeof TRACK_PARAMETERS)[number];

/** What a section's running tracks say about one parameter.
 *  - numeric: lowest and highest value across the tracks that have one;
 *  - categorical: every distinct value across the tracks, as concept IRIs
 *    (or the synthetic NOT_ELECTRIFIED value), labels in `categories`.
 *  A section absent from `values` has no track with this parameter in
 *  RINF — rendered as "no data", never as a default. */
export type SectionParameterValue =
  | { kind: "numeric"; min: number; max: number }
  | { kind: "categorical"; values: string[] };

export interface SectionParameters {
  param: TrackParameterId;
  kind: "numeric" | "categorical";
  unit?: string;
  /** Keyed by section-of-line IRI (SectionOfLineProperties.rinfUri). */
  values: Record<string, SectionParameterValue>;
  /** Labels for categorical values. `label` is absent when RINF's own
   *  vocabulary has no label for the code (some are referenced by data
   *  but not defined); the UI then shows the code itself. */
  categories: { value: string; label?: string; sections: number }[];
}

/** Synthetic electrification value: a contact-line system of type "Not
 *  electrified" (RINF models non-electrified track that way, without an
 *  energy supply system). Distinct from "no data": tracks with no
 *  contact-line system at all are simply absent. */
export const NOT_ELECTRIFIED = "urn:carto-rinf:not-electrified";

/** Typed detail of one section of line (GET /api/sections-of-line/detail). */
export interface SectionOfLineDetail {
  rinfUri: string;
  label: FieldValue<string>;
  lengthKm: FieldValue<number>;
  nature: FieldValue<RinfLink>;
  nationalLine: FieldValue<RinfLink>;
  infrastructureManager: FieldValue<RinfLink>;
  opStart: { uopid: string; name: FieldValue<string> };
  opEnd: { uopid: string; name: FieldValue<string> };
  validityPeriod: FieldValue<string>;
  /** Count of running tracks (a derived aggregate: absent means zero). */
  runningTracks: number;
  parameters: Partial<Record<TrackParameterId, SectionParameterValue>>;
  /** Labels for the categorical values in `parameters`. */
  categoryLabels: Record<string, string>;
}

/** One national line in a country (era:nationalLine), for the line picker. */
export interface NationalLine {
  iri: string;
  label: string;
  sections: number;
  lengthKm: number;
}

export interface LineProfileSegment {
  rinfUri: string;
  /** Position along the chained line, in km from its start. */
  startKm: number;
  endKm: number;
  /** False when RINF has no length for this section: it's drawn with a
   *  nominal width so the sequence stays readable, and flagged. */
  lengthKnown: boolean;
  /** Whether the section runs opEnd → opStart in this chain. */
  reversed: boolean;
  from: { uopid: string; name: FieldValue<string> };
  to: { uopid: string; name: FieldValue<string> };
  parameters: Partial<Record<TrackParameterId, SectionParameterValue>>;
}

export interface LineProfile {
  line: { iri: string; label: string };
  /** One run per connected group of sections, longest first. Within a
   *  run, consecutive segments share an operational point. */
  runs: LineProfileSegment[][];
  categoryLabels: Record<string, string>;
}

/** Every API response is wrapped so the frontend can distinguish a live
 *  endpoint/network failure from legitimately-absent RINF data.
 *
 *  `wikidata: "unavailable"` is set on a layer enriched from Wikidata
 *  (primary locations, tunnels, bridges) when Wikidata's query service
 *  couldn't be asked: the RINF data is complete, but no feature carries
 *  Wikidata facts, which isn't the same as none matching. The backend asks
 *  again after a few minutes. */
export type ApiEnvelope<T> =
  | { status: "ok"; data: T; wikidata?: "unavailable" }
  | { status: "error"; message: string };
