import { warningBoxStyle } from "./OptionalLayerWarning";

interface Props {
  /** The layers loaded without their Wikidata facts, lower case. */
  layers: string[];
}

/** "a", "a and b", "a, b and c". */
export function listOf(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : (items[0] ?? "");
}

/** Wikidata's query service didn't answer, so these layers came without
 *  their Wikidata facts. Said on the map so that it doesn't read as
 *  "nothing matched". No Retry button: the backend won't ask Wikidata again
 *  for a few minutes, and the layers ask again on that schedule by
 *  themselves (WIKIDATA_RETRY_MS in App). */
export function WikidataWarning({ layers }: Props) {
  return (
    <div style={warningBoxStyle} role="status">
      Wikidata didn't answer, so {listOf(layers)} show no Wikidata facts for now. That doesn't mean they have none.
      The RINF data is complete. Trying again every 5 minutes.
    </div>
  );
}
