import React from "react";
import Link from "next/link";

interface CarCellProps {
  carId?: number;
  // The number on the car (#93).
  carNumber?: number;
  carName?: string;
}

/** Shows what the table's data already holds; it fetches nothing (#89). */
const CarCell: React.FC<CarCellProps> = ({ carId, carNumber, carName }) => {
  const label = [carNumber !== undefined ? `#${carNumber}` : "", carName ?? ""].filter(Boolean).join(" ") || "Car";

  return (
    <td className="py-2 px-2">
      {carId ? (
        <Link href={`/cars/${carId}`} className="text-blue-600 hover:underline">
          {label}
        </Link>
      ) : (
        <span className="text-gray-400">No Car</span>
      )}
    </td>
  );
};

export default CarCell;
