"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { state } from "@/lib/utils/state";
import { fetchNextHeat, formatPlace, HeatEntry, isHeatScored, placeErrors, saveHeatResults, withEmptyLanes } from "@/lib/api/heats";
import { fetchLaterRaces, Race, RACE_TYPE_LABELS } from "@/lib/api/races";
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
  // Scoring one heat at a time (#88): offer "Save and next heat", make Enter
  // do that, and put the cursor in the first place field.
  saveAndNext?: boolean;
}

type SaveStatus = "idle" | "saving" | "saved" | "failed";

const HeatLanesTable: React.FC<HeatLanesTableProps> = ({
  groups,
  raceId,
  emptyMessage,
  compact,
  heatLabels,
  onHeatSaved,
  saveAndNext,
}) => {
  const router = useRouter();
  const { isAdmin } = useAdmin();
  const usableLanes = useUsableLanes();
  // Places typed but not saved yet, keyed `${heatId}-${idx}`. Kept as text so
  // a cleared field stays empty instead of becoming 0.
  const [editResults, setEditResults] = useState<Record<string, string>>({});
  // Heats whose saved places the scorer chose to change with "Edit".
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  // Heats where Save was pressed, so empty fields are flagged too.
  const [attempted, setAttempted] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState<Record<string, SaveStatus>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [localGroups, setLocalGroups] = useState(groups);
  // Races already created from this race's results; editing warns about them.
  const [laterRaces, setLaterRaces] = useState<Race[]>([]);

  // Start over whenever the page passes new heats.
  useEffect(() => {
    setLocalGroups(groups);
    setEditResults({});
    setEditing({});
    setAttempted({});
    setStatus({});
    setMessages({});
  }, [groups]);

  // Whether another heat is left to score after each heat, keyed by heat ID.
  // The last heat of a round hides "Save and next heat" (#88).
  const [hasNext, setHasNext] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!saveAndNext || !isAdmin || raceId === undefined || raceId === "") return;
    let cancelled = false;
    for (const g of groups) {
      fetchNextHeat(raceId, g.heatId)
        .then(next => { if (!cancelled) setHasNext(h => ({ ...h, [String(g.heatId)]: next !== null })); })
        .catch(() => { /* unknown: keep showing the button */ });
    }
    return () => { cancelled = true; };
  }, [saveAndNext, isAdmin, raceId, groups]);

  useEffect(() => {
    if (!isAdmin || raceId === undefined || raceId === "") return;
    let cancelled = false;
    fetchLaterRaces(raceId)
      .then(races => { if (!cancelled) setLaterRaces(races); })
      .catch(() => { /* the warning is a helper; leave it off */ });
    return () => { cancelled = true; };
  }, [isAdmin, raceId]);

  if (!localGroups || localGroups.length === 0) {
    return <div className="text-gray-600 text-sm">{emptyMessage}</div>;
  }

  const key = (heatId: string | number, idx: number) => `${heatId}-${idx}`;

  /** The place showing in each car's field: typed if changed, else stored. */
  function currentValues(group: HeatLanesGroup): string[] {
    return group.entries.map((e, idx) => editResults[key(group.heatId, idx)] ?? (e.result ? String(e.result) : ""));
  }

  /**
   * Errors to show per car, checked on every keystroke. A field left empty is
   * only flagged after Save is pressed, so the scorer isn't nagged while
   * still typing the heat in.
   */
  function visibleErrors(group: HeatLanesGroup): Array<string | null> {
    const values = currentValues(group);
    // Entries are only the lanes with a car, so empty lanes are never placed
    // and places run from 1 to the number of cars (#86).
    const errors = placeErrors(values);
    return errors.map((error, i) => (values[i] === "" && !attempted[String(group.heatId)] ? null : error));
  }

  async function handleSave(group: HeatLanesGroup, thenNext: boolean) {
    const heatKey = String(group.heatId);
    setAttempted(a => ({ ...a, [heatKey]: true }));
    const values = currentValues(group);
    if (placeErrors(values).some(m => m !== null)) {
      setStatus(s => ({ ...s, [heatKey]: "failed" }));
      setMessages(m => ({ ...m, [heatKey]: "Not saved. Fix the places marked in red." }));
      return;
    }
    if (raceId === undefined || raceId === "") return;

    setStatus(s => ({ ...s, [heatKey]: "saving" }));
    setMessages(m => ({ ...m, [heatKey]: "" }));
    let saved: HeatEntry[];
    try {
      saved = await saveHeatResults(raceId, group.heatId, group.entries.map((e, idx) => ({ id: e.id, result: Number(values[idx]) })));
    } catch (err) {
      // The server saves a heat entirely or not at all, so nothing changed.
      setStatus(s => ({ ...s, [heatKey]: "failed" }));
      setMessages(m => ({ ...m, [heatKey]: `Not saved: ${err instanceof Error ? err.message : "please try again."}` }));
      return;
    }

    // Show the places as stored; the server saved every lane, so the typed
    // place stands in for any lane missing from the response.
    const storedById = new Map(saved.map(l => [String(l.id), l.result]));
    setLocalGroups(prev => prev.map(g =>
      g.heatId === group.heatId
        ? { ...g, entries: g.entries.map((e, idx) => ({ ...e, result: storedById.get(String(e.id)) ?? Number(values[idx]) })) }
        : g
    ));
    setEditResults(r => {
      const copy = { ...r };
      group.entries.forEach((_, idx) => delete copy[key(group.heatId, idx)]);
      return copy;
    });
    setEditing(e => ({ ...e, [heatKey]: false }));
    setAttempted(a => ({ ...a, [heatKey]: false }));
    setStatus(s => ({ ...s, [heatKey]: "saved" }));
    onHeatSaved?.();

    if (!thenNext) return;
    try {
      const next = await fetchNextHeat(raceId, group.heatId);
      if (next) {
        router.push(`/races/${next.raceId}/heats/${next.heatId}`);
      } else {
        setMessages(m => ({ ...m, [heatKey]: "Saved. All heats in this stage are scored." }));
      }
    } catch (err) {
      setMessages(m => ({ ...m, [heatKey]: `Saved, but couldn't find the next heat: ${err instanceof Error ? err.message : "try again."}` }));
    }
  }

  function cancelEdit(group: HeatLanesGroup) {
    const heatKey = String(group.heatId);
    setEditResults(r => {
      const copy = { ...r };
      group.entries.forEach((_, idx) => delete copy[key(group.heatId, idx)]);
      return copy;
    });
    setEditing(e => ({ ...e, [heatKey]: false }));
    setAttempted(a => ({ ...a, [heatKey]: false }));
    setStatus(s => ({ ...s, [heatKey]: "idle" }));
    setMessages(m => ({ ...m, [heatKey]: "" }));
  }

  const laterRacesWarning = laterRaces.length > 0 && (
    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded p-1 max-w-56" data-testid="later-races-warning">
      Already used to create{" "}
      {laterRaces.map(r => `${RACE_TYPE_LABELS[r.raceType] ?? r.raceType} (race ${r.id})`).join(", ")}.
      Changing places here won&apos;t change who is in {laterRaces.length === 1 ? "it" : "them"}.
    </p>
  );

  // Only the first field of the first heat still being entered gets the cursor.
  const firstEditableHeat = saveAndNext ? localGroups.find(g => !isHeatScored(g.entries)) : undefined;

  // Get logged-in carId from session
  const loggedInCarId = state.getItem("logged_in_carId");
  return (
    <div className={`overflow-x-auto ${compact ? '' : 'mb-8'}`}>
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
            const heatKey = String(group.heatId);
            const scored = isHeatScored(group.entries);
            // A scored heat shows its saved places until the scorer presses Edit (#88).
            const entering = isAdmin && (!scored || !!editing[heatKey]);
            const errors = entering ? visibleErrors(group) : [];
            const values = currentValues(group);
            const heatStatus = status[heatKey] ?? "idle";
            const saving = heatStatus === "saving";
            // Each prior group contributes its entry fields plus its action buttons, so tab order stays heat by heat.
            const priorTabCount = localGroups.slice(0, groupIdx).reduce((acc, g) => acc + g.entries.length + 3, 0);
            const buttonTab = priorTabCount + group.entries.length + 1;
            // Shown until the server says this is the round's last heat.
            const showNext = !!saveAndNext && hasNext[heatKey] !== false;
            // One row per usable lane; lanes without a car show as empty (#86).
            // idx is the car's position in group.entries, used for edits and errors.
            const slots = withEmptyLanes(group.entries.map((entry, idx) => ({ lane: entry.lane, entry, idx })), usableLanes);
            const rowCount = slots.length;
            return slots.map((slot, slotIdx) => {
              const heatCell = slotIdx === 0 && (
                <td className="py-2 px-2 align-top" rowSpan={rowCount}>
                  <div className="flex flex-col gap-1">
                    <span>Heat {Number(group.heatId) + 1}</span>
                    {heatLabels?.[heatKey] && (
                      <span className="text-xs font-semibold text-amber-700" data-testid="heat-label">{heatLabels[heatKey]}</span>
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
                <td className="py-2 px-2 align-top" rowSpan={rowCount} data-testid={`heat-status-${group.heatId}`}>{scored ? "Completed" : "Upcoming"}</td>
              );
              const actionCell = slotIdx === 0 && isAdmin && (
                <td className="py-2 px-2 align-top" rowSpan={rowCount} data-testid="heat-actions">
                  <div className="flex flex-col gap-2 items-start">
                    {entering ? (
                      <>
                        {scored && laterRacesWarning}
                        {showNext && (
                          <button
                            onClick={() => handleSave(group, true)}
                            className="bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700 text-sm disabled:opacity-50"
                            disabled={saving}
                            tabIndex={buttonTab}
                          >
                            {saving ? "Saving..." : "Save and next heat"}
                          </button>
                        )}
                        <button
                          data-testid={`save-heat-${group.heatId}`}
                          onClick={() => handleSave(group, false)}
                          className={`${showNext ? "bg-white text-blue-700 border border-blue-600 hover:bg-blue-50" : "bg-blue-600 text-white hover:bg-blue-700"} px-3 py-1.5 rounded text-sm disabled:opacity-50`}
                          disabled={saving}
                          tabIndex={buttonTab + 1}
                        >
                          {saving && !showNext ? "Saving..." : "Save Heat"}
                        </button>
                        {scored && (
                          <button
                            onClick={() => cancelEdit(group)}
                            className="bg-red-600 text-white px-3 py-1.5 rounded hover:bg-red-700 text-sm disabled:opacity-50"
                            disabled={saving}
                            tabIndex={buttonTab + 2}
                          >
                            Cancel
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="text-green-700 font-semibold" data-testid="heat-saved">✓ Saved</span>
                        <button
                          onClick={() => {
                            setEditing(e => ({ ...e, [heatKey]: true }));
                            setStatus(s => ({ ...s, [heatKey]: "idle" }));
                            setMessages(m => ({ ...m, [heatKey]: "" }));
                          }}
                          className="bg-gray-200 text-gray-800 px-3 py-1.5 rounded hover:bg-gray-300 text-sm"
                          tabIndex={buttonTab}
                        >
                          Edit
                        </button>
                      </>
                    )}
                    {messages[heatKey] && (
                      <span
                        role={heatStatus === "failed" ? "alert" : "status"}
                        className={`text-xs max-w-56 ${heatStatus === "failed" ? "text-red-600" : "text-green-700"}`}
                        data-testid="heat-message"
                      >
                        {messages[heatKey]}
                      </span>
                    )}
                  </div>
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
              const fieldError = errors[idx];
              const errorId = `error-${group.heatId}-${idx}`;
              return (
                <tr key={`${group.heatId}-${idx}`} data-testid={`heat-${group.heatId}-lane-${entry.lane}`} className={`border-t${isLoggedInCar ? ' bg-yellow-100 font-bold' : ''}`}>
                {heatCell}
                <td className="py-2 px-2">{entry.lane}</td>
                <td className="py-2 px-2">
                  {entering ? (
                    <div className="flex flex-col items-center">
                      <input
                        type="number"
                        data-testid={`place-heat-${group.heatId}-lane-${entry.lane}`}
                        inputMode="numeric"
                        min={1}
                        max={group.entries.length}
                        value={values[idx]}
                        aria-label={`Place for lane ${entry.lane}`}
                        onChange={e => {
                          const value = e.target.value;
                          setEditResults(r => ({ ...r, [key(group.heatId, idx)]: value }));
                        }}
                        onKeyDown={e => {
                          // Enter saves the heat, so a round can be scored without the mouse (#88).
                          if (e.key === "Enter") {
                            e.preventDefault();
                            if (!saving) handleSave(group, !!saveAndNext);
                          }
                        }}
                        autoFocus={firstEditableHeat === group && idx === 0}
                        className={`border p-1 w-14 text-center ${fieldError ? 'border-red-500' : ''}`}
                        tabIndex={priorTabCount + idx + 1}
                        disabled={saving}
                        aria-invalid={!!fieldError}
                        aria-describedby={fieldError ? errorId : undefined}
                      />
                      {fieldError && (
                        <span id={errorId} className="text-xs text-red-600 mt-1">{fieldError}</span>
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
