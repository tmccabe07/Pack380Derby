import { fetchPinewoodAPI } from "./api";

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

/**
 * Builds an Error from a failed response, using the server's message when it
 * sends one. The server writes these for volunteers (e.g. "Lane 6 isn't on a
 * 5-lane track..."); request validation errors arrive as an array.
 */
async function errorFromResponse(res: Response, fallback: string): Promise<Error> {
  try {
    const body = await res.json();
    const message = Array.isArray(body?.message)
      ? [...new Set(body.message)].join(" ")
      : body?.message;
    if (typeof message === "string" && message.trim()) return new Error(message);
  } catch {
    // Not JSON: fall through to the generic message.
  }
  return new Error(fallback);
}

// Unified configuration updater
export async function updateConfiguration({ numLanes, usableLanes }: { numLanes: number; usableLanes: number[] }) {
  // Send lane count and usable lanes in one request: usable lanes are
  // validated against the lane count, so separate parallel requests could be
  // checked in the wrong order and fail (see docs/decisions/0002).
  const res = await fetchPinewoodAPI(`/api/competition/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ numLanes, usableLanes }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Failed to update configuration");
  // Return updated config
  return getConfiguration();
}
// Unified configuration fetcher
export async function getConfiguration() {
  // Fetch total lanes, usable lanes, and optionally voting categories
  const [total, usable, cats] = await Promise.all([
    getTotalLanes(),
    getUsableLanes(),
    getVotingCategories()
  ]);
  return {
    numLanes: total.numLanes,
    usableLanes: usable.usableLanes,
    votingCategories: cats || []
  };
}
// Voting Categories API (now at /api/voting/category)
export async function getVotingCategories(): Promise<VotingCategory[]> {
  const res = await fetchPinewoodAPI(`/api/voting/category`);
  if (!res.ok) throw new Error("Failed to fetch voting categories");
  return res.json();
}

import type { VotingCategory } from "@/types/VotingCategory";

export async function updateVotingCategories(categories: Array<Pick<VotingCategory, "name" | "description">>) {
  // Fetch existing categories
  const existingRes = await fetchPinewoodAPI(`/api/voting/category`);
  if (!existingRes.ok) throw new Error("Failed to fetch existing voting categories");
  const existing = await existingRes.json();
  const categoryList: { id?: number; name: string; description?: string }[] = Array.isArray(existing)
    ? existing
    : existing.categories || [];

  // Delete categories not in the new list
  for (const cat of categoryList) {
    if (!categories.some(c => c.name === cat.name)) {
      if (cat.id !== undefined) {
        await fetchPinewoodAPI(`/api/voting/category/${cat.id}`, {
          method: "DELETE",
        });
      }
    }
  }

  // Create or update categories
  for (const cat of categories) {
    const existingCat = categoryList.find(c => c.name === cat.name);
    if (!existingCat) {
      // Create new category
      await fetchPinewoodAPI(`/api/voting/category`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cat.name, description: cat.description }),
      });
    } else if (existingCat.description !== cat.description) {
      // Update description if changed
      await fetchPinewoodAPI(`/api/voting/category/${existingCat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: cat.description }),
      });
    }
  }

  // Return updated categories
  return getVotingCategories();
}

export async function getTotalLanes() {
  const res = await fetchPinewoodAPI(`/api/competition/total-lanes`);
  if (!res.ok) throw new Error("Failed to fetch total lanes");
  return res.json();
}
export async function setTotalLanes(numLanes: number) {
  const res = await fetchPinewoodAPI(`/api/competition/total-lanes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ numLanes }),
  });
  if (!res.ok) throw new Error("Failed to set total lanes");
  return res.json();
}
export async function updateTotalLanes(numLanes: number) {
  const res = await fetchPinewoodAPI(`/api/competition/total-lanes`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ numLanes }),
  });
  if (!res.ok) throw new Error("Failed to update total lanes");
  return res.json();
}
export async function getUsableLanes() {
  const res = await fetchPinewoodAPI(`/api/competition/usable-lanes`);
  if (!res.ok) throw new Error("Failed to fetch usable lanes");
  return res.json();
}
export async function setUsableLanes(usableLanes: number[]) {
  const res = await fetchPinewoodAPI(`/api/competition/usable-lanes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usableLanes }),
  });
  if (!res.ok) throw new Error("Failed to set usable lanes");
  return res.json();
}
export async function updateUsableLanes(usableLanes: number[]) {
  const res = await fetchPinewoodAPI(`/api/competition/usable-lanes`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usableLanes }),
  });
  if (!res.ok) throw new Error("Failed to update usable lanes");
  return res.json();
}
export async function getMultipliers() {
  const res = await fetchPinewoodAPI(`/api/competition/multipliers`);
  if (!res.ok) throw new Error("Failed to fetch multipliers");
  return res.json();
}
export async function setSemifinalMultiplier(multiplier: number) {
  const res = await fetchPinewoodAPI(`/api/competition/semifinal-multiplier`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ multiplier }),
  });
  if (!res.ok) throw new Error("Failed to set semifinal multiplier");
  return res.json();
}
export async function updateSemifinalMultiplier(multiplier: number) {
  const res = await fetchPinewoodAPI(`/api/competition/semifinal-multiplier`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ multiplier }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Failed to update semifinal multiplier");
  return res.json();
}
export async function setFinalMultiplier(multiplier: number) {
  const res = await fetchPinewoodAPI(`/api/competition/final-multiplier`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ multiplier }),
  });
  if (!res.ok) throw new Error("Failed to set final multiplier");
  return res.json();
}
export async function updateFinalMultiplier(multiplier: number) {
  const res = await fetchPinewoodAPI(`/api/competition/final-multiplier`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ multiplier }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Failed to update final multiplier");
  return res.json();
}
