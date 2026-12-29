import React from "react";
import Link from "next/link";
import { isCub } from "@/lib/utils/race-labels";
import { packLabel } from "@/lib/utils/packs";

interface RacerCellProps {
  racerId?: number;
  racerName?: string;
  racerType?: string | null;
  den?: string | null;
  rank?: string | null;
  pack?: string | null;
}

/** Shows what the table's data already holds; it fetches nothing (#89). */
const RacerCell: React.FC<RacerCellProps> = ({ racerId, racerName, racerType, den, rank, pack }) => {
  // A multi-pack event shows the pack where a single pack shows the den (#103).
  const group = pack ? packLabel(pack) : isCub({ racerType }) ? den : null;
  return (
  <td className="py-2 px-2">
    {racerId ? (
      <span>
        <Link href={`/racers/${racerId}`} className="text-green-600 hover:underline">
          {racerName || `Racer #${racerId}`}
        </Link>
        {group && (
          <span className="ml-2 text-xs text-gray-500">({isCub({ racerType }) ? `${rank} ` : ""}{group})</span>
        )}
      </span>
    ) : (
      <span className="text-gray-400">No Racer</span>
    )}
  </td>
  );
};

export default RacerCell;
