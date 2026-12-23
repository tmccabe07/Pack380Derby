"use client";
import { useState } from "react";
import { Car } from "@/lib/api/cars";
import {
  CategoryResult,
  clearCategoryWinner,
  setCategoryPublished,
  setCategoryWinner,
} from "@/lib/api/voting";

interface Props {
  result: CategoryResult;
  cars: Car[];
  /** Called after any change so the page reloads the totals and flags. */
  onChanged: () => void | Promise<void>;
}

/**
 * Organizer view of one voting category (#189): totals, tie warning, winner
 * override and the publish switch. What this shows is not public until the
 * organizer publishes it.
 */
export default function CategoryResultsCard({ result, cars, onChanged }: Props) {
  const [overrideCarId, setOverrideCarId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const carName = (id: number | null) => {
    if (id === null) return null;
    const car = cars.find((c) => Number(c.id) === id);
    return car ? `#${car.carNumber} ${car.name}` : "Unknown car";
  };
  const overridden = result.overrideCarId !== null;
  const winnerName = carName(result.winnerCarId);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-8 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <h2 className="text-xl font-semibold">{result.name}</h2>
        {result.tie && !overridden && (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-sm text-amber-800">Tie for first: pick a winner</span>
        )}
        {overridden && (
          <span className="rounded bg-purple-100 px-2 py-0.5 text-sm text-purple-800">Winner overridden</span>
        )}
        <span
          className={`rounded px-2 py-0.5 text-sm ${
            result.published ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"
          }`}
        >
          {result.published ? "Published" : "Not published"}
        </span>
      </div>

      <p className="mb-3">
        Winner: <span className="font-bold">{winnerName ?? "none yet"}</span>
        {overridden && result.overrideNote && (
          <span className="text-gray-600"> (note: {result.overrideNote})</span>
        )}
      </p>

      {result.scores.length === 0 ? (
        <p className="text-gray-500 mb-3">No votes yet.</p>
      ) : (
        <table className="mb-3 text-sm">
          <tbody>
            {result.scores.map((s) => (
              <tr key={s.carId}>
                <td className="pr-6 py-0.5">{s.carName ? `#${s.carNumber} ${s.carName}` : carName(s.carId)}</td>
                <td className="py-0.5 font-semibold">{s.totalScore ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="flex flex-wrap items-end gap-2 mb-3">
        <label className="text-sm">
          <span className="block text-gray-700">Override winner</span>
          <select
            className="rounded border px-2 py-1"
            value={overrideCarId}
            onChange={(e) => setOverrideCarId(e.target.value)}
            aria-label={`Override winner for ${result.name}`}
          >
            <option value="">Choose a car…</option>
            {cars.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.carNumber} {c.name}
                {c.racer?.name ? ` (${c.racer.name})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-gray-700">Note (organizers only)</span>
          <input
            className="rounded border px-2 py-1"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            aria-label={`Override note for ${result.name}`}
          />
        </label>
        <button
          className="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
          disabled={busy || overrideCarId === ""}
          onClick={() =>
            run(async () => {
              await setCategoryWinner(result.categoryId, Number(overrideCarId), note);
              setOverrideCarId("");
              setNote("");
            })
          }
        >
          Set winner
        </button>
        {overridden && (
          <button
            className="rounded border px-3 py-1 disabled:opacity-50"
            disabled={busy}
            onClick={() => run(() => clearCategoryWinner(result.categoryId))}
          >
            Use vote count instead
          </button>
        )}
      </div>

      <button
        className={`rounded px-3 py-1 text-white disabled:opacity-50 ${
          result.published ? "bg-gray-600" : "bg-green-700"
        }`}
        disabled={busy || (!result.published && result.winnerCarId === null)}
        onClick={() => run(() => setCategoryPublished(result.categoryId, !result.published))}
      >
        {result.published ? "Unpublish" : "Publish winner to Results"}
      </button>
      {!result.published && result.winnerCarId === null && (
        <span className="ml-2 text-sm text-gray-500">Needs a winner first.</span>
      )}

      {error && (
        <div role="alert" className="mt-2 text-red-600">
          {error}
        </div>
      )}
    </div>
  );
}
