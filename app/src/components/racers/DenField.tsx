"use client";
import { Den, densForRank } from "@/lib/utils/dens";

/**
 * A cub's den: a dropdown of the dens with the chosen rank, or a text box
 * until the organizer has set dens up (#206).
 */
export default function DenField({
  id,
  dens,
  rank,
  value,
  onChange,
}: {
  id: string;
  dens: Den[];
  rank: string;
  value: string;
  onChange: (den: string) => void;
}) {
  const options = densForRank(dens, rank);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-bold mb-1">Den</label>
      {dens.length === 0 ? (
        <input id={id} type="text" className="border p-2 w-full" value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <select id={id} className="border p-2 w-full" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select a den</option>
          {options.map((d) => (
            <option key={d.number} value={String(d.number)}>Den {d.number}</option>
          ))}
        </select>
      )}
      {dens.length > 0 && options.length === 0 && (
        <p className="mt-1 text-sm text-yellow-800">No {rank} dens are set up. Add one on the Competition page.</p>
      )}
    </div>
  );
}
