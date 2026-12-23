import React, { useEffect, useState } from "react";
import Link from "next/link";
import { fetchCarById } from "@/lib/api/cars";

interface CarCellProps {
  carId?: number;
  carName?: string;
}

// The leaderboard APIs return car ids; the number on the car (#93) comes from the car itself.
const CarCell: React.FC<CarCellProps> = ({ carId, carName }) => {
  const [name, setName] = useState<string | undefined>(carName);
  const [carNumber, setCarNumber] = useState<number | undefined>();

  useEffect(() => {
    setName(carName);
    if (!carId) return;
    let cancelled = false;
    fetchCarById(String(carId))
      .then(c => {
        if (cancelled) return;
        setCarNumber(c?.carNumber);
        if (!carName) setName(c?.name);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [carId, carName]);

  const label = [carNumber !== undefined ? `#${carNumber}` : "", name ?? ""].filter(Boolean).join(" ") || "Car";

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
