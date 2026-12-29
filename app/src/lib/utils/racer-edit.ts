import { Racer, RacerType, RankType } from "@/lib/api/racers";
import { ranksForDivision } from "./racer-filters";

/** The fields an organizer can change on a racer (#94). */
export interface RacerEdit {
  name: string;
  racerType: RacerType;
  rank: RankType;
  den: string;
  pack: string;
}

/** Starts an edit from the racer as stored. */
export function toRacerEdit(racer: Racer): RacerEdit {
  const racerType = racer.racerType ?? RacerType.CUB;
  return {
    name: racer.name,
    racerType,
    rank: racer.rank ?? ranksForDivision(racerType)[0],
    den: racer.den ?? "",
    pack: racer.pack ?? "",
  };
}

/**
 * Changes one field. Changing the division moves the rank to the division's
 * first valid rank when the current one doesn't belong to it, and siblings
 * and adults have no den.
 */
export function changeRacerEdit<K extends keyof RacerEdit>(edit: RacerEdit, key: K, value: RacerEdit[K]): RacerEdit {
  const next = { ...edit, [key]: value };
  if (key === "racerType") {
    const ranks = ranksForDivision(next.racerType);
    if (!ranks.includes(next.rank)) next.rank = ranks[0];
    if (next.racerType !== RacerType.CUB) next.den = "";
  }
  return next;
}

/** A message for the first problem with the edit, or null when it can be saved. */
export function racerEditProblem(edit: RacerEdit, multiPack = false): string | null {
  if (!edit.name.trim()) return "Enter a name for the racer.";
  if (!ranksForDivision(edit.racerType).includes(edit.rank)) {
    return `${edit.rank} isn't a rank for the ${edit.racerType} division.`;
  }
  if (edit.racerType === RacerType.CUB) {
    if (multiPack && !edit.pack.trim()) return "Enter a pack for this cub.";
    if (!multiPack && !edit.den.trim()) return "Choose a den for this cub.";
  }
  return null;
}

/** The body sent to the API: only the editable fields, name trimmed. */
export function racerUpdateBody(edit: RacerEdit): Racer {
  return {
    name: edit.name.trim(),
    racerType: edit.racerType,
    rank: edit.rank,
    den: edit.racerType === RacerType.CUB ? edit.den.trim() : "",
    pack: edit.pack.trim(),
  };
}
