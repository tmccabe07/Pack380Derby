import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";
import { RacerType } from "./racers";
import { RaceType } from "./races";

/** Rounds whose totals and places the organizer publishes (#97). */
export type PublishableStage = RaceType.Semifinal | RaceType.Final;

export interface RoundPublication {
  racerType: RacerType;
  stage: PublishableStage;
  published: boolean;
}

export function isPublishableStage(raceType: RaceType): raceType is PublishableStage {
  return raceType === RaceType.Semifinal || raceType === RaceType.Final;
}

export async function fetchPublication(): Promise<RoundPublication[]> {
  const res = await fetchPinewoodAPI(`/api/publication`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to load which results are published");
  return res.json();
}

/** Organizer only. The server refuses while heats are unscored or a run-off is needed. */
export async function setRoundPublished(
  racerType: RacerType,
  stage: PublishableStage,
  published: boolean,
): Promise<RoundPublication[]> {
  const res = await fetchPinewoodAPI(`/api/publication/${racerType}/${stage}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ published }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Failed to change whether results are published");
  return res.json();
}

/** Best of the Rest has its own switch, separate from the rounds (#97). */
export async function fetchBestOfTheRestPublished(): Promise<boolean> {
  const res = await fetchPinewoodAPI(`/api/publication/best-of-the-rest`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to load whether Best of the Rest is published");
  return (await res.json()).published;
}

/** Organizer only. Refused until the cub semifinal and final are fully scored. */
export async function setBestOfTheRestPublished(published: boolean): Promise<boolean> {
  const res = await fetchPinewoodAPI(`/api/publication/best-of-the-rest`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ published }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Failed to change whether Best of the Rest is published");
  return (await res.json()).published;
}

/**
 * Organizer only: chooses which tied car wins a Best of the Rest rank, or with
 * null clears the choice. Publishing is refused while a tie has no winner.
 */
export async function setBestOfTheRestWinner(rank: string, carId: number | null): Promise<void> {
  const res = await fetchPinewoodAPI(`/api/publication/best-of-the-rest/winner/${rank}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ carId }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Failed to choose the Best of the Rest winner");
}
