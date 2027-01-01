import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";
import type { VoteSubmission } from "@/types/VoteSubmission";

export enum VoteScoreField {
  CarId = "carId",
  CarName = "carName",
  TotalScore = "totalScore"
}

export type VoteScore = {
  [VoteScoreField.CarId]: number;
  [VoteScoreField.CarName]: string;
  [VoteScoreField.TotalScore]: number;
};

// Submit a vote for a car in a category, with voterIdentifier
export async function submitVote(vote: VoteSubmission) {
  const res = await fetchPinewoodAPI(`/api/voting`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(vote),
  });
  if (!res.ok) throw await errorFromResponse(res, "Failed to submit vote");
  return res.json();
}
// Get all votes or votes by racerId
export async function getVotes(racerId?: string | number) {
  const endpoint = racerId
    ? `/api/voting/voter/${encodeURIComponent(racerId)}`
    : `/api/voting`;
  const res = await fetchPinewoodAPI(endpoint);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch votes");
  return res.json();
}

// Get votes for a specific category
export async function getVoteByCategory(category: string) {
  const res = await fetchPinewoodAPI(`/api/voting/category/${encodeURIComponent(category)}`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch votes for category");
  return res.json();
}

// Get vote scores for a specific category
export async function getVoteScoresByCategory(category: string): Promise<VoteScore[]> {
  const res = await fetchPinewoodAPI(`/api/voting/category/${encodeURIComponent(category)}/scores`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch vote scores for category");
  return res.json();
}

// Get a specific vote by ID
export async function getVoteById(id: string | number) {
  const res = await fetchPinewoodAPI(`/api/voting/${id}`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch vote by ID");
  return res.json();
}

/** One category as the organizer sees it, from GET /voting/results (#189). */
export interface CategoryResult {
  categoryId: number;
  name: string;
  description: string | null;
  scores: { carId: number; carNumber?: number; carName?: string; totalScore: number | null }[];
  /** Two or more cars share the top score, so the votes name no winner. */
  tie: boolean;
  computedWinnerCarId: number | null;
  overrideCarId: number | null;
  overrideNote: string | null;
  /** The override if there is one, otherwise the vote leader. */
  winnerCarId: number | null;
  published: boolean;
}

/** A published People's Choice winner. Deliberately has no vote counts. */
export interface PublishedWinner {
  categoryId: number;
  categoryName: string;
  carId: number;
  carNumber: number;
  carName: string;
  carPhotoUrl: string | null;
  racerName: string;
}

// Organizer only: totals, ties, override and published state per category.
export async function getVotingResults(): Promise<CategoryResult[]> {
  const res = await fetchPinewoodAPI(`/api/voting/results`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch voting results");
  return res.json();
}

// Anyone: winners of published categories only.
export async function getPublishedWinners(): Promise<PublishedWinner[]> {
  const res = await fetchPinewoodAPI(`/api/voting/winners`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch People's Choice winners");
  return res.json();
}

// Organizer: pick a winner instead of the vote count (for example to break a tie).
export async function setCategoryWinner(categoryId: number, carId: number, note?: string): Promise<void> {
  const res = await fetchPinewoodAPI(`/api/voting/category/${categoryId}/winner`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ carId, ...(note?.trim() ? { note: note.trim() } : {}) }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Failed to set the winner");
}

// Organizer: drop the override and go back to the vote count.
export async function clearCategoryWinner(categoryId: number): Promise<void> {
  const res = await fetchPinewoodAPI(`/api/voting/category/${categoryId}/winner`, { method: "DELETE" });
  if (!res.ok) throw await errorFromResponse(res, "Failed to clear the winner override");
}

// Organizer: show or hide a category's winner on the public results page.
export async function setCategoryPublished(categoryId: number, published: boolean): Promise<void> {
  const res = await fetchPinewoodAPI(`/api/voting/category/${categoryId}/published`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ published }),
  });
  if (!res.ok) throw await errorFromResponse(res, published ? "Failed to publish" : "Failed to unpublish");
}
