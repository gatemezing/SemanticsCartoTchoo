import type { OperationalPointWikidata, WifiAccess } from "@carto-rinf/shared-types";
import { compactIri } from "../rdf/prefixes";
import { rinfRecordUrl } from "../rdf/rinfRecord";
import { WIFI_LABELS, type WifiStationEntry } from "../map/wifi";

const MATCHED_ON: Record<OperationalPointWikidata["matchedBy"], string> = {
  "primary-location-code": "primary location code",
  "era-id": "ERA ID",
  "uic-station-code": "UIC station code, within 1 km",
};

const linkStyle = { color: "var(--link)", textDecoration: "none" } as const;

interface Props {
  wifi: WifiAccess;
  entries: readonly WifiStationEntry[];
  status: "loading" | "error" | "ready";
  countryLabel: string;
  selectedUopid: string | null;
  /** Shows one point: flies to it and opens its panel. */
  onSelect: (entry: WifiStationEntry) => void;
  onZoomAll: () => void;
  /** Ends the Wi-Fi filter. */
  onClose: () => void;
}

/** The points the Wi-Fi filter keeps, listed so they can be found: a name
 *  flies to the point and opens it, and each row links its Wikidata station
 *  (by its entity IRI, shown as wd:Q…) and its RINF record (ERA's describe
 *  page). The same points are highlighted in pink on the map. */
export function WifiStationList({
  wifi,
  entries,
  status,
  countryLabel,
  selectedUopid,
  onSelect,
  onZoomAll,
  onClose,
}: Props) {
  const label = WIFI_LABELS[wifi];
  return (
    <div
      role="region"
      aria-label={`${label} stations`}
      style={{
        background: "var(--surface-translucent)",
        color: "var(--text)",
        borderRadius: 6,
        boxShadow: "var(--shadow-md)",
        padding: "8px 10px",
        fontSize: 12,
        width: 240,
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 6 }}>
        <strong>
          {label} in {countryLabel}
          {status === "ready" && ` (${entries.length.toLocaleString()})`}
        </strong>
        <button
          onClick={onClose}
          aria-label="Stop filtering by Wi-Fi"
          style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: 14 }}
        >
          ×
        </button>
      </div>
      {status === "loading" && <div style={{ color: "var(--text-muted)" }}>Matching Wikidata stations…</div>}
      {status === "error" && <div style={{ color: "var(--text-muted)" }}>Wikidata unavailable: nothing to list.</div>}
      {status === "ready" && entries.length === 0 && (
        <div style={{ color: "var(--text-muted)", marginTop: 2 }}>
          No point here is matched to a Wikidata station recording {label.toLowerCase()}.
        </div>
      )}
      {status === "ready" && entries.length > 0 && (
        <>
          <div style={{ color: "var(--text-muted)", fontSize: 11, margin: "2px 0 4px" }}>
            Highlighted in pink on the map. Click a name to go there.{" "}
            <button
              onClick={onZoomAll}
              style={{
                padding: 0,
                border: "none",
                background: "none",
                cursor: "pointer",
                font: "inherit",
                color: "var(--link)",
              }}
            >
              Zoom to all
            </button>
          </div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: "35vh", overflowY: "auto" }}>
            {entries.map((entry) => (
              <StationRow
                key={entry.uopid}
                entry={entry}
                selected={entry.uopid === selectedUopid}
                onSelect={() => onSelect(entry)}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** One station: its name opens it, then its Wikidata item (by entity IRI,
 *  shown as wd:Q…), its RINF describe page and its uopid. Also used by the
 *  Europe-wide list (WifiDialog). */
export function StationRow({
  entry,
  selected,
  onSelect,
}: {
  entry: Pick<WifiStationEntry, "uopid" | "name" | "rinfUri" | "station">;
  selected: boolean;
  onSelect: () => void;
}) {
  const wikidataIri = `http://www.wikidata.org/entity/${entry.station.qid}`;
  const rinfHref = rinfRecordUrl(entry.rinfUri);
  const matched = `Matched on ${MATCHED_ON[entry.station.matchedBy]} ${entry.station.matchedValue}`;
  return (
    <li
      style={{
        padding: "3px 4px",
        borderTop: "1px solid var(--divider)",
        borderRadius: 4,
        background: selected ? "var(--divider)" : undefined,
      }}
    >
      <button
        onClick={onSelect}
        aria-current={selected || undefined}
        title={`Show ${entry.name} (${entry.uopid}) on the map`}
        style={{
          display: "block",
          width: "100%",
          padding: 0,
          border: "none",
          background: "none",
          cursor: "pointer",
          font: "inherit",
          fontWeight: selected ? 700 : 600,
          color: "inherit",
          textAlign: "left",
        }}
      >
        {entry.name}
      </button>
      <div style={{ fontSize: 11, display: "flex", flexWrap: "wrap", gap: "0 8px" }}>
        <a
          href={wikidataIri}
          title={`${wikidataIri}${entry.station.label ? ` (${entry.station.label})` : ""}. ${matched}.`}
          target="_blank"
          rel="noopener noreferrer"
          style={linkStyle}
        >
          {compactIri(wikidataIri)}
        </a>
        {rinfHref && (
          <a href={rinfHref} title={entry.rinfUri} target="_blank" rel="noopener noreferrer" style={linkStyle}>
            RINF describe
          </a>
        )}
        <span style={{ color: "var(--text-subtle)" }}>{entry.uopid}</span>
      </div>
    </li>
  );
}
