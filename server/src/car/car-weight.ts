// Car weights are in ounces (#221).

export const MAX_CAR_WEIGHT = 5;
export const CAR_WEIGHT_DECIMALS = 3;

export const CAR_WEIGHT_RULE = `weight must be a number of ounces above 0 and at most ${MAX_CAR_WEIGHT.toFixed(2)}, with no more than ${CAR_WEIGHT_DECIMALS} decimal places`;

/** True when a newly entered weight is allowed. */
export function isValidCarWeight(weight: number): boolean {
  return (
    weight > 0 &&
    weight <= MAX_CAR_WEIGHT &&
    Number(weight.toFixed(CAR_WEIGHT_DECIMALS)) === weight
  );
}

/**
 * Reads a weight written as text, such as "5.0" or "4.9 oz", as found in CSV
 * files and in backups made while weight was free text. Returns undefined for
 * anything else. Doesn't check the limit.
 */
export function parseWeightText(text: string): number | undefined {
  const match = /^\s*(\d+(?:\.\d*)?|\.\d+)\s*(?:oz)?\s*$/i.exec(text);
  return match ? Number(match[1]) : undefined;
}
