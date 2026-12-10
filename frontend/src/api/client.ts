import type {
  ApiEnvelope,
  CountryInfo,
  DescribeResult,
  InfrastructureCollection,
  InfrastructureKind,
  LineProfile,
  NationalLine,
  SectionOfLineDetail,
  SectionParameters,
  TrackParameterId,
  OperationalPointDetail,
  OperationalPointsCollection,
  OperationalPointWikidataMap,
  PrimaryLocationsCollection,
  RinfDataset,
  SectionOfLineCollection,
  TunnelsCollection,
  WifiSummary,
} from "@carto-rinf/shared-types";

/** Empty by default: same-origin relative `/api/...` calls, which is what
 *  local dev (Vite's proxy) and the Docker Compose setup (nginx proxies
 *  `/api` to the backend container) both rely on. A static deployment with
 *  no same-origin backend (e.g. GitHub Pages) sets VITE_API_BASE_URL at
 *  build time to an absolute URL of a separately-hosted backend instead —
 *  the backend's CORS is already wide open, so cross-origin calls work. */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

async function getEnvelope<T>(path: string): Promise<T> {
  return (await getOkEnvelope<T>(path)).data;
}

/** A layer enriched from Wikidata, and whether Wikidata couldn't be asked
 *  for it: then no feature carries Wikidata facts, which isn't the same as
 *  none matching (see ApiEnvelope). */
export interface Enriched<T> {
  data: T;
  wikidataUnavailable: boolean;
}

async function getEnriched<T>(path: string): Promise<Enriched<T>> {
  const body = await getOkEnvelope<T>(path);
  return { data: body.data, wikidataUnavailable: body.wikidata === "unavailable" };
}

async function getOkEnvelope<T>(path: string): Promise<Extract<ApiEnvelope<T>, { status: "ok" }>> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`);
  } catch {
    throw new Error("Could not reach the backend API — is it running?");
  }

  let body: ApiEnvelope<T>;
  try {
    body = (await response.json()) as ApiEnvelope<T>;
  } catch {
    throw new Error(
      `Backend API returned an unexpected (non-JSON) response, HTTP ${response.status}`,
    );
  }

  if (body.status === "error") throw new Error(body.message);
  return body;
}

export function fetchCountries(): Promise<CountryInfo[]> {
  return getEnvelope("/api/countries");
}

export function fetchOperationalPoints(
  country: string,
): Promise<OperationalPointsCollection> {
  return getEnvelope(`/api/operational-points?country=${country}`);
}

export function fetchSectionsOfLine(
  country: string,
): Promise<SectionOfLineCollection> {
  return getEnvelope(`/api/sections-of-line?country=${country}`);
}

export function fetchTunnels(country: string): Promise<Enriched<TunnelsCollection>> {
  return getEnriched(`/api/tunnels?country=${country}`);
}

export function fetchPrimaryLocations(
  country: string,
): Promise<Enriched<PrimaryLocationsCollection>> {
  return getEnriched(`/api/primary-locations?country=${country}`);
}

/** The Wikidata station matched to each operational point, by uopid. */
export function fetchOperationalPointWikidata(country: string): Promise<OperationalPointWikidataMap> {
  return getEnvelope(`/api/wikidata/stations?country=${country}`);
}

/** Europe-wide: RINF stations by the Wi-Fi recorded for them in Wikidata. */
export function fetchWifiSummary(): Promise<WifiSummary> {
  return getEnvelope("/api/wikidata/wifi");
}

export function fetchOperationalPointDetail(
  uopid: string,
): Promise<OperationalPointDetail> {
  return getEnvelope(`/api/operational-points/${encodeURIComponent(uopid)}`);
}

export function fetchDescribe(
  iri: string,
  direction: "out" | "in",
): Promise<DescribeResult> {
  return getEnvelope(
    `/api/describe?iri=${encodeURIComponent(iri)}&direction=${direction}`,
  );
}

export function fetchDatasets(): Promise<RinfDataset[]> {
  return getEnvelope("/api/datasets");
}

/** Only bridges are enriched from Wikidata; other kinds are never flagged. */
export function fetchInfrastructure(
  kind: InfrastructureKind,
  country: string,
): Promise<Enriched<InfrastructureCollection>> {
  return getEnriched(`/api/infrastructure/${kind}?country=${country}`);
}

export function fetchSectionParameters(
  country: string,
  param: TrackParameterId,
): Promise<SectionParameters> {
  return getEnvelope(`/api/section-parameters?country=${country}&param=${param}`);
}

export function fetchSectionDetail(iri: string): Promise<SectionOfLineDetail> {
  return getEnvelope(`/api/sections-of-line/detail?iri=${encodeURIComponent(iri)}`);
}

export function fetchNationalLines(country: string): Promise<NationalLine[]> {
  return getEnvelope(`/api/lines?country=${country}`);
}

export function fetchLineProfile(country: string, line: string): Promise<LineProfile> {
  return getEnvelope(
    `/api/line-profile?country=${country}&line=${encodeURIComponent(line)}`,
  );
}

/** Direct download link (not fetched): the browser saves the Turtle file. */
export function describeTurtleUrl(iri: string): string {
  return `${API_BASE_URL}/api/describe.ttl?iri=${encodeURIComponent(iri)}`;
}
