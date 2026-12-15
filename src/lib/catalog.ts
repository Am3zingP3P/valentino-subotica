import "server-only";
import type { Catalog } from "@/lib/types";
import { seedCatalog } from "@/content/catalog.seed";

/**
 * Single read API for services, categories and staff — used by marketing pages AND booking.
 * Owner: booking agent. Contract: keep this signature. The implementation should read from
 * Postgres when a database is configured (falling back to the seed when it is not).
 */
export async function getCatalog(): Promise<Catalog> {
  return seedCatalog;
}
