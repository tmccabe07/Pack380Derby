"use client";
import { useState } from "react";
import { updateDens } from "@/lib/api/competition";
import { SCOUT_RANKS } from "@/components/racers/NewScoutFields";
import { Den } from "@/lib/utils/dens";

interface Row {
  number: string;
  rank: string;
}

const toRows = (dens: Den[]): Row[] => dens.map((d) => ({ number: String(d.number), rank: d.rank }));

/** Which rank each den is this year. Saved as one list (#206). */
export default function DenConfig({ initial }: { initial: Den[] }) {
  const [rows, setRows] = useState<Row[]>(() => toRows(initial));
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  const edit = (next: Row[]) => {
    setRows(next);
    setMessage(null);
  };
  const change = (index: number, changes: Partial<Row>) =>
    edit(rows.map((row, i) => (i === index ? { ...row, ...changes } : row)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (rows.some((r) => !/^\d+$/.test(r.number.trim()))) {
      setMessage({ error: true, text: "Enter a number for every den." });
      return;
    }
    try {
      const saved = await updateDens(rows.map((r) => ({ number: Number(r.number), rank: r.rank })));
      setRows(toRows(saved.dens));
      setMessage({ error: false, text: "Dens saved." });
    } catch (err) {
      setMessage({ error: true, text: err instanceof Error ? err.message : "Failed to save dens" });
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
      <h2 className="text-xl font-bold mb-4">Dens</h2>
      <p className="mb-4 text-sm text-gray-600">
        List this year&apos;s dens and the rank of each. Registration and roster import then only accept these dens.
        With no dens listed, any den can be typed. Changing the list doesn&apos;t change racers already entered.
      </p>
      <form onSubmit={save} className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              aria-label={`Den number, row ${i + 1}`}
              type="number"
              min={1}
              className="border p-2 w-24"
              value={row.number}
              onChange={(e) => change(i, { number: e.target.value })}
            />
            <select
              aria-label={`Rank, row ${i + 1}`}
              className="border p-2 w-32"
              value={row.rank}
              onChange={(e) => change(i, { rank: e.target.value })}
            >
              {SCOUT_RANKS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <button type="button" className="text-red-700 underline text-sm" onClick={() => edit(rows.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
        <div className="flex gap-4">
          <button type="button" className="text-blue-700 underline text-sm" onClick={() => edit([...rows, { number: "", rank: SCOUT_RANKS[0] }])}>
            Add den
          </button>
          <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">Save dens</button>
        </div>
        {message && (
          <p role={message.error ? "alert" : "status"} className={message.error ? "text-red-600" : "text-green-700"}>{message.text}</p>
        )}
      </form>
    </div>
  );
}
