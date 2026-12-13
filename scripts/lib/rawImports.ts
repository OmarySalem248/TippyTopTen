import { createHash } from "node:crypto";
import type { Tx } from "./db.ts";

export async function requireApprovedSource(tx: Tx, sourceId: string) {
  const [source] = await tx`select approved from facts.sources where id = ${sourceId}`;
  if (!source?.approved) {
    throw new Error(`Source '${sourceId}' is not approved in facts.sources; refusing to import.`);
  }
}

/**
 * Stores a payload once per checksum. Seeing it again returns the original import id and fetch
 * date, so reprocessing it is idempotent.
 */
export async function storeRawImport(
  tx: Tx,
  sourceId: string,
  payload: unknown,
  fetchedOn: string,
): Promise<{ importId: string; fetchedOn: string; alreadyStored: boolean }> {
  const checksum = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  const [stored] = await tx`
    select id, fetched_at::date::text as fetched_on from facts.raw_imports
    where source_id = ${sourceId} and checksum = ${checksum}`;
  if (stored) {
    return {
      importId: stored.id as string,
      fetchedOn: stored.fetched_on as string,
      alreadyStored: true,
    };
  }
  const [raw] = await tx`
    insert into facts.raw_imports (source_id, fetched_at, checksum, payload)
    values (${sourceId}, ${fetchedOn}, ${checksum}, ${tx.json(payload as never)})
    returning id`;
  return { importId: raw!.id as string, fetchedOn, alreadyStored: false };
}
