"use client";
import { useEffect, useState } from "react";
import { fetchRacers } from "@/lib/api/racers";
import { packOptions } from "@/lib/utils/packs";

/** A typed pack number, suggesting the packs already entered (#103). */
export default function PackField({
  id,
  value,
  onChange,
  optional = false,
}: {
  id: string;
  value: string;
  onChange: (pack: string) => void;
  optional?: boolean;
}) {
  const [packs, setPacks] = useState<string[]>([]);
  useEffect(() => {
    let ignore = false;
    fetchRacers()
      .then((racers) => { if (!ignore) setPacks(packOptions(racers)); })
      // Suggestions are a convenience; the box works without them.
      .catch(() => undefined);
    return () => { ignore = true; };
  }, []);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-bold mb-1">{optional ? "Pack (optional)" : "Pack"}</label>
      <input
        id={id}
        type="text"
        list={`${id}-options`}
        maxLength={30}
        className="border p-2 w-full"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={`${id}-options`}>
        {packs.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </div>
  );
}
