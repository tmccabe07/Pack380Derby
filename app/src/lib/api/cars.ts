import { fetchPinewoodAPI } from "./api";
import { DERBY_API_URL } from "../config/apiConfig";
import { errorFromResponse } from "./errors";
import { RacerType, fetchRacerById } from "./racers";
import { Racer } from "./racers";
import { pinewoodKit } from "@/assets/images";
import { RankType } from "@/lib/api/racers";

export interface Car {
  id: string;
  // The number written on the car. Show this, not id, wherever a person sees a
  // number; id is for URLs and API calls only (#93).
  carNumber: number;
  // A link to the photo, set by the server. Pass it through getCarImage.
  photoUrl?: string | null;
  // A smaller copy, for lists.
  thumbUrl?: string | null;
  // Only sent when saving: a new photo as a data URI, or "" to remove it.
  image?: string;
  // A smaller copy of `image`, sent with it.
  thumbnail?: string;
  year: number;
  racerId: string;
  weight: number; // ounces
  name: string;
  racer?: Racer;
}

/**
 * A car as sent to the server. The number is assigned unless an organizer sets
 * it. Weight may be the text typed in the form; the server converts and checks it.
 */
export type CarInput = Omit<Car, "id" | "carNumber" | "weight"> & { carNumber?: number; weight: number | string };

export interface CarRaceEntry {
  raceId: number;
  heatId: number;
  lane: number;
  result?: number;
  raceType?: number;
}

/**
 * Fetch a car by its ID, attaching racer if needed.
 * @param carId - Car ID
 * @returns Car object or null if not found
 */
export async function fetchCarById(carId: string): Promise<Car | null> {
  const res = await fetchPinewoodAPI(`/api/car/${carId}`);
  if (!res.ok) return null;
  const car: Car = await res.json();
  if (car && car.racerId && !car.racer) {
    try {
      car.racer = await fetchRacerById(car.racerId);
    } catch {
      car.racer = undefined;
    }
  }
  return car;
}

/**
 * Fetch cars by rank using the RankType enum.
 * @param rank - RankType value
 * @returns Array of Car objects
 */
export async function fetchCarsByRank(rank: RankType): Promise<Car[]> {
  const res = await fetchPinewoodAPI(`/api/car/byRank/${rank}`);
  if (!res.ok) {
    throw await errorFromResponse(res, `Failed to fetch cars for rank: ${rank}`);
  }
  const cars: Car[] = await res.json();
  return Promise.all(cars.map(enrichCar));
}

/**
 * Fetch cars by cub, sibling, or adult using the RacerType enum.
 * @param type - RacerType value
 * @returns Array of Car objects
 */
export async function fetchCarsByRacerType(type: RacerType): Promise<Car[]> {
  const res = await fetchPinewoodAPI(`/api/car/byRacerType/${type}`);
  if (!res.ok) {
    throw await errorFromResponse(res, `Failed to fetch cars for racer type: ${type}`);
  }
  const cars: Car[] = await res.json();
  return Promise.all(cars.map(enrichCar));

}


/**
 * Fetch the cars of every division (cub, sibling and adult), in car number order.
 * Goes through the by-division route because it returns each car with its racer
 * already attached, so there is no request per car.
 */
export async function fetchCarsForAllDivisions(): Promise<Car[]> {
  const divisions = [RacerType.CUB, RacerType.SIBLING, RacerType.ADULT];
  const cars = (await Promise.all(divisions.map(fetchCarsByRacerType))).flat();
  return cars.sort((a, b) => a.carNumber - b.carNumber);
}

/**
 * Fetch all cars, optionally filtered by racerId. Attaches racer and normalizes image.
 * @param racerId - Optional racer ID to filter
 * @returns Array of Car objects
 */
export async function fetchCars(racerId?: string) {
  const url = racerId
    ? `/api/car?racerId=${encodeURIComponent(racerId)}`
    : `/api/car`;
  const res = await fetchPinewoodAPI(url);
  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to fetch cars");
  }
  const cars: Car[] = await res.json();
  return Promise.all(cars.map(enrichCar));
}

/**
 * Enrich a car object by attaching racer and normalizing image.
 * @param car - Car object
 */
export async function enrichCar(car: Car): Promise<Car> {
  
  if (!car.racer && car.racerId) {
    try {
      car.racer = await fetchRacerById(car.racerId);
      car.photoUrl = car.photoUrl || pinewoodKit;
    } catch {
      car.racer = undefined;
    }
  }
  return car;
}

/** The request body for saving a car. The server rejects its own photo links. */
function carBody(car: CarInput): string {
  return JSON.stringify({ ...car, photoUrl: undefined, thumbUrl: undefined });
}

/**
 * Create a new car entry.
 * @param newCar - Car data (without ID)
 * @returns Created Car object
 */
export async function createCar(newCar: CarInput): Promise<Car> {
  const res = await fetchPinewoodAPI(`/api/car`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: carBody(newCar),
  });

  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to create car");
  }

  const createdCar: Car = await res.json();
  return createdCar;
}

/**
 * Update an existing car by ID.
 * @param id - Car ID to update
 * @param car - Car data (without ID)
 * @returns Updated Car object
 */
export async function updateCar(id: string, car: CarInput): Promise<Car> {
  const res = await fetchPinewoodAPI(`/api/car/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: carBody(car),
  });
  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to update car");
  }
  return res.json();
}

/**
 * Fetch all race entries for a car.
 * @param carId - Car ID
 * @returns Array of CarRaceEntry objects
 */
export async function fetchCarRaces(carId: string | number): Promise<CarRaceEntry[]> {
  const res = await fetchPinewoodAPI(`/api/car/${carId}/races`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch car races");
  return res.json();
}

// Normalize car image: if base64 without data URI prefix, add jpeg prefix.
/**
 * Normalize a car photo to something an <img> can load: a photo link from the
 * API, a data URI or an external URL.
 * @param image - Car image string
 * @returns Valid image URI string
 */
export function getCarImage(image?: string): string {
  if (!image) return "";
  // A photo link is relative to the API, which may not be the app's address.
  if (image.startsWith("/api/")) return `${DERBY_API_URL}${image}`;
  // If already a data URI or external URL, return unchanged
  if (image.startsWith("data:") || image.startsWith("http")) return image;
  // Heuristic: base64 strings often contain / or + and are long; just prefix.
  return `data:image/jpeg;base64,${image}`;
}

/**
 * Delete a car by its ID.
 * @param carId - Car ID
 * @returns True if deleted, false otherwise
 */
export async function deleteCarById(carId: string): Promise<boolean> {
  const res = await fetchPinewoodAPI(`/api/car/${carId}`, { method: "DELETE" });
  return res.ok;
}