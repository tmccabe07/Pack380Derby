// User-facing validation messages for competition settings. The app shows
// these to volunteers as-is, so they say what's wrong and how to fix it.

/** The physical track supports at most this many lanes. */
export const MAX_LANES = 6;

export const LANE_COUNT_MESSAGE = `The track can have 1 to ${MAX_LANES} lanes.`;

export const LANE_LIST_FORMAT_MESSAGE =
  'Enter lane numbers separated by commas, for example 1,2,3,4.';

export const EMPTY_LANES_MESSAGE = `At least one lane must be usable. ${LANE_LIST_FORMAT_MESSAGE}`;

export const INVALID_LANE_NUMBER_MESSAGE = `Lane numbers must be whole numbers starting at 1. ${LANE_LIST_FORMAT_MESSAGE}`;

export const MULTIPLIER_MESSAGE =
  'Multipliers must be whole numbers of 1 or more (the number of full heats that advance).';

/** "6", "6 and 7", "5, 6 and 7" */
function joinLanes(lanes: number[]): string {
  if (lanes.length === 1) return String(lanes[0]);
  return `${lanes.slice(0, -1).join(', ')} and ${lanes[lanes.length - 1]}`;
}

export function duplicateLanesMessage(lanes: number[]): string {
  const plural = lanes.length > 1;
  return `Lane${plural ? 's' : ''} ${joinLanes(lanes)} ${plural ? 'are' : 'is'} listed more than once. List each usable lane once.`;
}

export function lanesOutOfRangeMessage(
  lanes: number[],
  numLanes: number,
): string {
  const plural = lanes.length > 1;
  const track = `${numLanes}-lane track`;
  return (
    `Lane${plural ? 's' : ''} ${joinLanes(lanes)} ${plural ? "aren't" : "isn't"} on a ${track}. ` +
    `Usable lanes must be between 1 and ${numLanes}. ` +
    `Remove ${plural ? 'them' : `lane ${lanes[0]}`} or increase the number of lanes.`
  );
}
