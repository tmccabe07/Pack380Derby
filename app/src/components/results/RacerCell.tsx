import React from "react";
import Link from "next/link";
import { isCub } from "@/lib/utils/race-labels";

interface RacerCellProps {
  racerId?: number;
  racerName?: string;
  racerType?: string | null;
  den?: string | null;
  rank?: string | null;
}

/** Shows what the table's data already holds; it fetches nothing (#89). */
const RacerCell: React.FC<RacerCellProps> = ({ racerId, racerName, racerType, den, rank }) => (
  <td className="py-2 px-2">
    {racerId ? (
      <span>
        <Link href={`/racers/${racerId}`} className="text-green-600 hover:underline">
          {racerName || `Racer #${racerId}`}
        </Link>
        {isCub({ racerType }) && den && (
          <span className="ml-2 text-xs text-gray-500">({rank} {den})</span>
        )}
      </span>
    ) : (
      <span className="text-gray-400">No Racer</span>
    )}
  </td>
);

export default RacerCell;
