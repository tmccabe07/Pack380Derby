"use client";
import Link from "next/link";
import React, { useState } from "react";
import { state } from "@/lib/utils/state";
import { formatPlace, HeatEntry, placeErrors, updateHeat, withEmptyLanes } from "@/lib/api/heats";
import { useAdmin } from "@/hooks/useAdmin";
import { useUsableLanes } from "@/hooks/useUsableLanes";

// Allow passing a superset (HeatLane) that has numeric carId; we'll normalize to string for display consistency.
type CompatibleHeatEntry = HeatEntry & { carId: string | number; };

export interface HeatLanesGroup {
  heatId: string | number;
  entries: CompatibleHeatEntry[];
}

interface HeatLanesTableProps {
  groups: HeatLanesGroup[]; // one or many heats
  raceId?: string | number;
  emptyMessage?: string;
  compact?: boolean;
  // Extra line under "Heat N", keyed by heat ID, e.g. which places a run-off heat decides (#87).
  heatLabels?: Record<string, string>;
  // Called after a heat's places are saved, so the page can refresh anything that depends on them.
  onHeatSaved?: () => void;
}

function computeStatus(entries: CompatibleHeatEntry[]): "Upcoming" | "Completed" {
  const allWithResult = entries.length > 0 && entries.every(e => typeof e.result === "number" && e.result > 0);
  return allWithResult ? "Completed" : "Upcoming";
}

const HeatLanesTable: React.FC<HeatLanesTableProps> = ({
  groups,
  raceId,
  emptyMessage,
  compact,
  heatLabels,
  onHeatSaved,
}) => {
  const { isAdmin } = useAdmin();
  const usableLanes = useUsableLanes();
  const [editResults, setEditResults] = useState<{ [key: string]: number }>({});
  const [saving, setSaving] = useState<{ [key: string]: boolean }>({});
  // savedState: 'false' | 'true' | 'failure'
  const [savedState, setSavedState] = useState<{ [key: string]: 'false' | 'true' | 'failure' }>({});
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ [key: string]: string }>({});
  const [localGroups, setLocalGroups] = useState(groups);
  // const [heatId, setHeatId] = useState<string | number>(groups.length === 1 ? groups[0].heatId : '');

  // Keep localGroups in sync if groups prop changes
  React.useEffect(() => {
    setLocalGroups(groups);
    // On load, set all to saved-false
    const initialState: { [key: string]: 'false' } = {};
    groups.forEach(g => {
      initialState[`${g.heatId}`] = 'false';
    });
    setSavedState(initialState);
    // setHeatId(groups.length === 1 ? groups[0].heatId : '');
  }, [groups]);

  if (!localGroups || localGroups.length === 0) {
    return <div className="text-gray-600 text-sm">{emptyMessage}</div>;
  }

  function validatePlaces(heatId: string | number, entries: CompatibleHeatEntry[], live = false, blurIdx?: number) {
    setSavedState(s => ({ ...s, [`${heatId}`]: 'false' }));
    // Entries are only the lanes with a car, so empty lanes are never placed
    // and places run from 1 to the number of cars (#86).
    const values = entries.map((e, idx) => editResults[`${heatId}-${idx}`] ?? e.result ?? '');
    const messages = placeErrors(values);
    const valid = messages.every(m => m === null);
    const errors: { [key: string]: string } = { ...fieldErrors };
    messages.forEach((message, i) => {
      if (!(live || blurIdx === i)) return;
      if (message) errors[`${heatId}-${i}`] = message;
      else delete errors[`${heatId}-${i}`];
    });
    setFieldErrors(errors);
    // Ensure saved state is set after update
  setTimeout(() => setSavedState(s => ({ ...s, [`${heatId}`]: 'false' })), 0);

    return valid;
  }

  async function handleSaveAll(heatId: string | number, entries: CompatibleHeatEntry[]) {
    setError(null);
    if (!validatePlaces(heatId, entries)) {
      setError("Please fix errors before saving.");
      setSavedState(s => ({ ...s, [`${heatId}`]: 'failure' }));
      return;
    }
    setSaving(s => ({ ...s, [`${heatId}`]: true }));
    try {
      const updatedEntries = entries.map((e, idx) => ({ ...e, result: editResults[`${heatId}-${idx}`] ?? e.result }));
      await updateHeat(String(heatId), updatedEntries);
      setLocalGroups(prevGroups => prevGroups.map(g =>
        g.heatId === heatId
          ? { ...g, entries: g.entries.map((e, idx) => ({ ...e, result: updatedEntries[idx].result })) }
          : g
      ));
      setEditResults(r => {
        const copy = { ...r };
        for (let i = 0; i < entries.length; i++) delete copy[`${heatId}-${i}`];
        return copy;
      });
      setFieldErrors({});
      setSavedState(s => ({ ...s, [`${heatId}`]: 'true' }));
      onHeatSaved?.();
    } catch {
      setError("Failed to save result");
      setSavedState(s => ({ ...s, [`${heatId}`]: 'failure' }));
    } finally {
      setSaving(s => ({ ...s, [`${heatId}`]: false }));
    }
  }

  // Get logged-in carId from session
  const loggedInCarId = state.getItem("logged_in_carId");
  return (
    <div className={`overflow-x-auto ${compact ? '' : 'mb-8'}`}>
      {error && <div className="text-red-600 mb-2">{error}</div>}
      <table className="min-w-full text-sm">
        <thead>
          <tr className="bg-gray-100">
            <th className="py-2 px-2 text-left">Heat</th>
            <th className="py-2 px-2 text-left">Lane</th>
            <th className="py-2 px-2 text-left">Place</th>
            <th className="py-2 px-2 text-left">Car #</th>
            <th className="py-2 px-2 text-left">Car Name</th>
            <th className="py-2 px-2 text-left">Racer Name</th>
            <th className="py-2 px-2 text-left">Status</th>
            {isAdmin && <th className="py-2 px-2 text-left">Action</th>}
          </tr>
        </thead>
        <tbody>
          {localGroups.map((group, groupIdx) => {
            const status = computeStatus(group.entries);
            const hasError = group.entries.some((_, idx) => fieldErrors[`${group.heatId}-${idx}`]);
            // Each prior group contributes its entry fields plus one extra focusable control (e.g., the per-heat Save/action button), hence the `+ 1`.
            const priorTabCount = localGroups.slice(0, groupIdx).reduce((acc, g) => acc + g.entries.length + 1, 0);
            // One row per usable lane; lanes without a car show as empty (#86).
            // idx is the car's position in group.entries, used for edits and errors.
            const slots = withEmptyLanes(group.entries.map((entry, idx) => ({ lane: entry.lane, entry, idx })), usableLanes);
            const rowCount = slots.length;
            return slots.map((slot, slotIdx) => {
              const heatCell = slotIdx === 0 && (
                <td className="py-2 px-2 align-top" rowSpan={rowCount}>
                  <div className="flex flex-col gap-1">
                    <span>Heat {Number(group.heatId) + 1}</span>
                    {heatLabels?.[String(group.heatId)] && (
                      <span className="text-xs font-semibold text-amber-700" data-testid="heat-label">{heatLabels[String(group.heatId)]}</span>
                    )}
                    {raceId && (
                      <div className="flex flex-col gap-1">
                        <Link href={`/races/${raceId}/heats/${group.heatId}`} className="text-blue-600 hover:underline text-xs">View Heat</Link>
                        <Link href={`/races/${raceId}`} className="text-blue-600 hover:underline text-xs">View Race</Link>
                      </div>
                    )}
                  </div>
                </td>
              );
              const statusCell = slotIdx === 0 && (
                <td className="py-2 px-2 align-top" rowSpan={rowCount}>{status}</td>
              );
              const actionCell = slotIdx === 0 && isAdmin && (
                <td className="py-2 px-2 align-top" rowSpan={rowCount}>
                  <button
                    onClick={() => handleSaveAll(group.heatId, group.entries)}
                    className={`bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700 text-sm${hasError ? ' opacity-50 cursor-not-allowed' : ''} saved-${savedState[`${group.heatId}`] || 'false'}`}
                    disabled={saving[`${group.heatId}`] || hasError}
                    tabIndex={priorTabCount + group.entries.length + 1}
                  >
                    {saving[`${group.heatId}`] ? 'Saving...' : savedState[`${group.heatId}`] === 'true' ? 'Saved' : savedState[`${group.heatId}`] === 'failure' ? 'Save Failed' : 'Save Heat'}
                  </button>
                </td>
              );
              if (!slot.entry) {
                return (
                  <tr key={`${group.heatId}-lane-${slot.lane}`} className="border-t text-gray-500" data-testid="empty-lane">
                    {heatCell}
                    <td className="py-2 px-2">{slot.lane}</td>
                    <td className="py-2 px-2 italic">empty</td>
                    <td className="py-2 px-2"></td>
                    <td className="py-2 px-2"></td>
                    <td className="py-2 px-2"></td>
                    {statusCell}
                    {actionCell}
                  </tr>
                );
              }
              const { entry, idx } = slot.entry;
              const isLoggedInCar = loggedInCarId && String(entry.carId) === String(loggedInCarId);
              return (
                <tr key={`${group.heatId}-${idx}`} className={`border-t${isLoggedInCar ? ' bg-yellow-100 font-bold' : ''}`}>
                {heatCell}
                <td className="py-2 px-2">{entry.lane}</td>
                <td className="py-2 px-2">
                  {isAdmin ? (
                    <div className="flex flex-col items-center">
                      <input
                        type="number"
                        min={1}
                        max={group.entries.length}
                        value={editResults[`${group.heatId}-${idx}`] ?? entry.result ?? ''}
                        onChange={e => {
                          setEditResults(r => {
                            const next = { ...r, [`${group.heatId}-${idx}`]: Number(e.target.value) };
                            validatePlaces(group.heatId, group.entries, true);
                            return next;
                          });
                        }}
                        onBlur={() => {
                          validatePlaces(group.heatId, group.entries, false, idx);
                        }}
                        className={`border p-1 w-14 text-center ${fieldErrors[`${group.heatId}-${idx}`] ? 'border-red-500' : ''}`}
                        tabIndex={priorTabCount + idx + 1}
                        disabled={saving[`${group.heatId}`]}
                        aria-invalid={!!fieldErrors[`${group.heatId}-${idx}`]}
                        aria-describedby={fieldErrors[`${group.heatId}-${idx}`] ? `error-${group.heatId}-${idx}` : undefined}
                      />
                      {fieldErrors[`${group.heatId}-${idx}`] && (
                        <span id={`error-${group.heatId}-${idx}`} className="text-xs text-red-600 mt-1">{fieldErrors[`${group.heatId}-${idx}`]}</span>
                      )}
                    </div>
                  ) : (
                    formatPlace(entry.result)
                  )}
                </td>
                <td className="py-2 px-2">{entry.carId ? <Link href={`/cars/${entry.carId}`} className="text-blue-600 hover:underline">{entry.carId}</Link> : '—'}</td>
                <td className="py-2 px-2">{entry.carId ? <Link href={`/cars/${entry.carId}`} className="text-blue-600 hover:underline">{entry.car?.name}</Link> : '—'}</td>
                <td className="py-2 px-2">{entry.car?.racer ? <Link href={`/racers/${entry.car?.racerId}`} className="text-green-600 hover:underline">{entry.car?.racer?.name}</Link> : '—'}</td>
                {statusCell}
                {actionCell}
              </tr>
              );
            });
          })}
        </tbody>
      </table>
    </div>
  );
};

export default HeatLanesTable;
