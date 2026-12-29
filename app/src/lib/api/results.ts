import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";
import { RankType } from "./racers";

export interface ResultItem {
	carId: number | string;
	carNumber?: number;
	carName?: string;
	racerId?: number | string;
	racerName?: string;
	pack?: string | null;
	place?: number;
	// Best of the Rest (#97): more than one car is tied for the award in this rank.
	tied?: boolean;
	// Organizers only: the tied car chosen as the winner.
	winner?: boolean;
}

/**
 * Fetches the 'best of the rest' results for a given rank from the Pinewood API.
 *
 * @param rank - The rank identifier for which to fetch 'best of the rest' results.
 * @returns A promise that resolves to the results data for the specified rank.
 * @throws Will throw an error if the API request fails.
 */
export async function fetchBestOfTheRestResults(rank: RankType): Promise<ResultItem[]> {
	const res = await fetchPinewoodAPI(`/api/results/best-of-the-rest/${rank}`);
	if (!res.ok) throw await errorFromResponse(res, `Failed to fetch best-of-the-rest results for rank ${rank}`);
	return res.json();
}

export interface TeamStanding {
	key: string;
	name: string;
	place: number;
	// Average pack position of the team's racers; lower is better.
	score: number;
	// Racers who have raced, out of the cubs with a registered car.
	racers: number;
	registered: number;
	rank: string;
}

export interface TeamStandings {
	dens: TeamStanding[];
	ranks: TeamStanding[];
	semifinalIncluded: boolean;
	finalIncluded: boolean;
}

/** Cub den and rank standings (#108). */
export async function fetchTeamStandings(): Promise<TeamStandings> {
	const res = await fetchPinewoodAPI(`/api/results/dens`);
	if (!res.ok) throw await errorFromResponse(res, "Failed to fetch den standings");
	return res.json();
}

/** The latest rounds counted in the standings, in words. */
export function standingsBasis(s: TeamStandings): string {
	if (s.finalIncluded) return s.semifinalIncluded ? "Includes semifinals and finals" : "Includes finals";
	return s.semifinalIncluded ? "Includes semifinals" : "Based on preliminaries";
}
