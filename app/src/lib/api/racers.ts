// lib/api/Racers.js
import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";

export enum RankType {
  Lion = "lion",
  Tiger = "tiger",
  Wolf = "wolf",
  Bear = "bear",
  Webelos = "webelos",
  AOL = "aol",
  Cub = "cub",
  Sibling = "sibling",
  Adult = "adult"
}

export enum RacerType {
  CUB = 'cub',
  SIBLING = 'sibling',
  ADULT = 'adult'
}

// Define what a Racer looks like
export interface Racer {
  id?: string;
  name: string;
  racerType?: RacerType | null;
  rank?: RankType;
  den?: string;
  pack?: string | null;
}

export async function fetchRacerById(racerId: string): Promise<Racer> {
  const res = await fetchPinewoodAPI(`/api/racer/${racerId}`);
  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to fetch racer");
  }
  return res.json();
}
export async function fetchRacers() {
  const res = await fetchPinewoodAPI(`/api/racer`);
  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to fetch Racers");
  }
  return res.json();
}

export async function createRacer(racer: Racer): Promise<Racer> {
  const res = await fetchPinewoodAPI(`/api/racer`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(racer),
  });

  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to create Racer");
  }

  return res.json();
}

export async function updateRacer(id: string, racer: Racer): Promise<Racer> {
  const res = await fetchPinewoodAPI(`/api/racer/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(racer),
  });

  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to update Racer");
  }

  return res.json();
}

export async function deleteRacerById(id?: string): Promise<void> {
  if (!id) {
    throw new Error("Racer ID is required for deletion");
  }
  const res = await fetchPinewoodAPI(`/api/racer/${id}`, {
    method: "DELETE",
  });

  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to delete Racer");
  }
}

export async function searchRacers(query: string): Promise<Racer[]> {
  const res = await fetchPinewoodAPI(`/api/racer/search?q=${encodeURIComponent(query)}`);
  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to search Racers");
  }
  return res.json();
}

export interface RosterImportResult {
  success: number;
  failed: number;
  errors: string[];
}

/** Uploads a roster CSV (header: name,den,rank,racertype) to the server. */
export async function importRacers(file: File): Promise<RosterImportResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetchPinewoodAPI(`/api/racer/import`, { method: "POST", body: form });
  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to import roster");
  }
  return res.json();
}

export const ROSTER_TEMPLATE_FILENAME = "pack380-roster-template.csv";

/**
 * A starter roster file: the exact header the server requires plus one example
 * row per racer type. The examples must be deleted or replaced before import.
 * Windows line endings so it opens cleanly in Excel; the server normalizes them.
 */
export const ROSTER_TEMPLATE_CSV =
  ["name,den,rank,racertype", "Jane Doe,5,lion,cub", "John Doe,,sibling,sibling", "Pat Smith,,adult,adult"].join("\r\n") +
  "\r\n";

/** The template for a multi-pack event: pack instead of den (#103). */
export const ROSTER_TEMPLATE_MULTI_PACK_CSV =
  ["name,den,rank,racertype,pack", "Jane Doe,,lion,cub,380", "Pat Smith,,wolf,cub,12"].join("\r\n") + "\r\n";
