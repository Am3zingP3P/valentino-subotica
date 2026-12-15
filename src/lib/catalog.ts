import "server-only";
import { cache } from "react";
import type { Catalog } from "@/lib/types";
import { seedCatalog } from "@/content/catalog.seed";
import { getDb } from "@/lib/db";
import { loadCatalogFromDb } from "@/lib/booking/data";

/**
 * Single read API for services, categories and staff — used by marketing pages AND booking.
 * Reads active services/staff from Postgres (ordered) when a database is configured; falls back to the
 * sample seed when there is no database or it is unreachable. `source` tells which one was used.
 */
export const getCatalog = cache(async function getCatalog(): Promise<Catalog> {
  try {
    const db = await getDb();
    if (!db) return seedCatalog;
    const full = await loadCatalogFromDb(db);
    return {
      departments: full.departments,
      categories: full.categories,
      services: full.services.filter((s) => s.active),
      staff: full.staff.filter((m) => m.active),
      source: "database",
    };
  } catch (error) {
    console.error("[catalog] database unavailable, using the sample catalog:", error);
    return seedCatalog;
  }
});
