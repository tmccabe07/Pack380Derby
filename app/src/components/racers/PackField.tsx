"use client";
import { usePackOptions } from "@/hooks/usePackOptions";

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
  const packs = usePackOptions();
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
