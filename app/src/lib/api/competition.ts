import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";

export const LANE_LIST_FORMAT_MESSAGE = "Enter lane numbers separated by commas, for example 1,2,3,4.";

/**
 * Parses the usable-lanes text box ("1, 2, 4"). Returns null if any entry
 * isn't a whole number of 1 or more, so typos aren't silently dropped.
 * Empty entries (e.g. a trailing comma) are ignored.
 */
export function parseLaneList(text: string): number[] | null {
  const parts = text.split(",").map((part) => part.trim()).filter((part) => part !== "");
  if (!parts.every((part) => /^\d+$/.test(part) && Number(part) >= 1)) return null;
  return parts.map(Number);
}

/** Lane and multiplier settings, as returned by GET/PUT /competition/config. */
export interface CompetitionConfig {
  numLanes: number;
  usableLanes: number[];
  usableLaneCount: number;
  semifinalMultiplier: number;
  finalMultiplier: number;
}

/** Reads all competition settings in one request. */
export async function getCompetitionConfig(): Promise<CompetitionConfig> {
  const res = await fetchPinewoodAPI(`/api/competition/config`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch competition configuration");
  return res.json();
}

/**
 * Partial update of competition settings; omitted fields keep their current
 * values. Everything is sent in one request so the server validates the
 * combined result (usable lanes depend on the lane count, see
 * docs/decisions/0002). Returns the full updated configuration.
 */
async function putCompetitionConfig(
  changes: Partial<Pick<CompetitionConfig, "numLanes" | "usableLanes" | "semifinalMultiplier" | "finalMultiplier">>,
  fallbackMessage: string,
): Promise<CompetitionConfig> {
  const res = await fetchPinewoodAPI(`/api/competition/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  if (!res.ok) throw await errorFromResponse(res, fallbackMessage);
  return res.json();
}

export function updateConfiguration({ numLanes, usableLanes }: { numLanes: number; usableLanes: number[] }) {
  return putCompetitionConfig({ numLanes, usableLanes }, "Failed to update configuration");
}

export function updateMultipliers({
  semifinalMultiplier,
  finalMultiplier,
}: {
  semifinalMultiplier: number;
  finalMultiplier: number;
}) {
  return putCompetitionConfig({ semifinalMultiplier, finalMultiplier }, "Failed to update multipliers");
}

// Voting Categories API (now at /api/voting/category)
export async function getVotingCategories(): Promise<VotingCategory[]> {
  const res = await fetchPinewoodAPI(`/api/voting/category`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch voting categories");
  return res.json();
}

import type { VotingCategory } from "@/types/VotingCategory";

export async function updateVotingCategories(categories: Array<Pick<VotingCategory, "name" | "description">>) {
  // Fetch existing categories
  const existingRes = await fetchPinewoodAPI(`/api/voting/category`);
  if (!existingRes.ok) throw await errorFromResponse(existingRes, "Failed to fetch existing voting categories");
  const existing = await existingRes.json();
  const categoryList: { id?: number; name: string; description?: string }[] = Array.isArray(existing)
    ? existing
    : existing.categories || [];

  // Delete categories not in the new list
  for (const cat of categoryList) {
    if (!categories.some(c => c.name === cat.name)) {
      if (cat.id !== undefined) {
        const res = await fetchPinewoodAPI(`/api/voting/category/${cat.id}`, {
          method: "DELETE",
        });
        if (!res.ok) throw await errorFromResponse(res, `Failed to delete voting category "${cat.name}"`);
      }
    }
  }

  // Create or update categories
  for (const cat of categories) {
    const existingCat = categoryList.find(c => c.name === cat.name);
    if (!existingCat) {
      // Create new category
      const res = await fetchPinewoodAPI(`/api/voting/category`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cat.name, description: cat.description }),
      });
      if (!res.ok) throw await errorFromResponse(res, `Failed to create voting category "${cat.name}"`);
    } else if (existingCat.description !== cat.description) {
      // Update description if changed
      const res = await fetchPinewoodAPI(`/api/voting/category/${existingCat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: cat.description }),
      });
      if (!res.ok) throw await errorFromResponse(res, `Failed to update voting category "${cat.name}"`);
    }
  }

  // Return what the server has now, not the local list
  return getVotingCategories();
}

