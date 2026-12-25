import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";
import { fetchCarById, Car } from "./cars";
import { RankType } from "./racers";

export interface ResultItem {
	carId: number | string;
	racerId?: number | string;
	place?: number;
	// Best of the Rest (#97): more than one car is tied for the award in this rank.
	tied?: boolean;
	// Organizers only: the tied car chosen as the winner.
	winner?: boolean;
	car?: Car | null;
}

/**
 * Fetches the results of the finalists for a given rank from the Pinewood API.
 *
 * @param rank - The rank identifier for which to fetch results.
 * @returns A promise that resolves to the results data for the specified rank.
 * @throws Will throw an error if the API request fails.
 */
export async function fetchAllResultsByRank(rank: RankType): Promise<ResultItem[]> {
	const res = await fetchPinewoodAPI(`/api/results?include=${rank}`);
	if (!res.ok) throw await errorFromResponse(res, `Failed to fetch results for rank ${rank}`);


		const results: Array<Partial<ResultItem>> = await res.json();
		// Attach car and racer info to each result
		const enriched = await Promise.all(results.map(async (result) => {
			let car = null;

			if (result.carId) {
				car = await fetchCarById(String(result.carId));
			}
			return { ...result, car } as ResultItem;
		}));


		return enriched;
}


/**
 * Fetches the results of the non-finalists for a given rank from the Pinewood API.
 *
 * @param rank - The rank identifier for which to fetch results.
 * @returns A promise that resolves to the results data for the specified rank.
 * @throws Will throw an error if the API request fails.
 */
export async function fetchResultsByRank(rank: RankType): Promise<ResultItem[]> {
	const res = await fetchPinewoodAPI(`/api/results?include=${rank}`);
	if (!res.ok) throw await errorFromResponse(res, `Failed to fetch results for rank ${rank}`);


		const results: Array<Partial<ResultItem>> = await res.json();

		// Attach car and racer info to each result
		const enriched = await Promise.all(results.map(async (result) => {
			let car = null;

			if (result.carId) {
				car = await fetchCarById(String(result.carId));
			}
			return { ...result, car } as ResultItem;
		}));

		return enriched;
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
	const results: Array<Partial<ResultItem>> = await res.json();
	// Attach car and racer info to each result
	const enriched = await Promise.all(results.map(async (result) => {
		let car = null;
		if (result.carId) {
			car = await fetchCarById(String(result.carId));
		}
		return { ...result, car } as ResultItem;
	}));
	return enriched;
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
