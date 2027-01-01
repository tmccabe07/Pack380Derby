"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { getCarImage } from "@/lib/api/cars";
import { getPublishedWinners, PublishedWinner } from "@/lib/api/voting";

/**
 * People's Choice on the public results page (#189). Shows only the winner of
 * each category the organizer has published: no vote counts, no runner-ups.
 * Renders nothing until at least one category is published, so families see no
 * empty heading while voting is still open.
 */
export default function PeoplesChoiceSection() {
  const [winners, setWinners] = useState<PublishedWinner[]>([]);

  useEffect(() => {
    let cancelled = false;
    getPublishedWinners()
      .then((w) => {
        if (!cancelled) setWinners(w);
      })
      // The rest of the results page is still useful without this section.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (winners.length === 0) return null;

  return (
    <section className="mb-10" aria-labelledby="peoples-choice-heading">
      <h2 id="peoples-choice-heading" className="text-2xl font-bold mb-2">
        People&apos;s Choice
      </h2>
      <p className="text-gray-600 mb-6 max-w-3xl">Winners of the pack vote.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {winners.map((w) => (
          <div key={w.categoryId} className="rounded-xl border border-gray-200 bg-white/70 p-6 shadow-sm">
            <h3 className="text-xl font-semibold mb-3">{w.categoryName}</h3>
            {w.carPhotoUrl && (
              <Image
                src={getCarImage(w.carPhotoUrl)}
                unoptimized
                alt={w.carName}
                width={160}
                height={120}
                className="object-cover rounded mb-3"
              />
            )}
            <Link href={`/cars/${w.carId}`} className="text-lg font-bold text-blue-600 hover:underline">
              #{w.carNumber} {w.carName}
            </Link>
            <div className="text-gray-700">{w.racerName}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
