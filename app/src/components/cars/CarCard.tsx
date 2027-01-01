interface CarCardProps {
  car: Car;
  onlyImage?: boolean;
  // A multi-pack event shows the racer's pack (#103).
  showPack?: boolean;
}

const IMAGE_DIMENSIONS = [640, 480].map(dim => dim * 0.5);
import Link from "next/link";
import Image from "next/image";
import { Car, getCarImage } from "@/lib/api/cars";
import { RankType } from "../../lib/api/racers";
import { packLabel } from "@/lib/utils/packs";

export default function CarCard({ car, onlyImage = false, showPack = false }: CarCardProps) {
  const racer = car.racer;
  // The placeholder for a car without a photo has no thumbnail.
  const photo = car.thumbUrl || car.photoUrl;
  const isCub = racer?.rank === RankType.Cub;

  const details = (
    <div className="ml-4 text-sm text-gray-700">
      <span className="font-bold">Car #{car.carNumber}</span>
      {racer?.name && <div><span className="font-medium"></span> {racer.name}</div>}
      {racer?.rank && <div><span className="font-medium"></span> {racer.rank}</div>}
      {showPack && racer?.pack && <div>{packLabel(racer.pack)}</div>}
      {!showPack && isCub && racer?.den && <div><span className="font-medium"></span> {racer.den}</div>}
    </div>
  );

  return onlyImage ? (
    <div className="block hover:bg-gray-50 rounded transition">
      <div className="flex items-center gap-2 p-2">
        {photo && (
          <Image
            src={getCarImage(photo)}
            // The optimizer would cache a private photo where anyone can fetch it.
            unoptimized
            alt={car.name}
            width={IMAGE_DIMENSIONS[0] * 0.5}
            height={IMAGE_DIMENSIONS[1] * 0.5}
            className="object-cover rounded"
          />
        )}
        <span className="font-bold">Car #{car.carNumber}</span>
      </div>
    </div>
  ) : (
    <Link href={`/cars/${car.id}`} className="block hover:bg-gray-50 rounded transition">
      <div className="flex items-center gap-2 p-2">
        {photo && (
          <Image
            src={getCarImage(photo)}
            // The optimizer would cache a private photo where anyone can fetch it.
            unoptimized
            alt={car.name}
            width={IMAGE_DIMENSIONS[0]}
            height={IMAGE_DIMENSIONS[1]}
            className="object-cover rounded"
          />
        )}
        <div className="text-lg font-semibold">{car.name}</div>
        {details}
      </div>
    </Link>
  );
}

