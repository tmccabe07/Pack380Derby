"use client";
import { VotingCategory } from "@/types/VotingCategory";
import { useEffect, useState } from "react";
import {
  getCompetitionConfig,
  updateConfiguration,
  updateMultipliers,
  type CompetitionConfig as CompetitionConfigData,
  getVotingCategories,
  updateVotingCategories,
  deleteVotingCategory,
  getVotingCategoryVoteCounts,
  parseLaneList,
  LANE_LIST_FORMAT_MESSAGE,
} from "@/lib/api/competition";
import { useAdmin } from "@/hooks/useAdmin";
import DenConfig from "@/components/competition/DenConfig";
import MultiPackConfig from "@/components/competition/MultiPackConfig";
import type { Den } from "@/lib/utils/dens";
import { log } from "@/lib/utils/log";

export default function CompetitionConfig() {
  const [config, setConfig] = useState<{ numLanes: number; usableLanes: number[] } | null>(null);
  const [multipliers, setMultipliers] = useState<{ semifinalMultiplier: number; finalMultiplier: number } | null>(null);
  const [votingCategories, setVotingCategories] = useState<VotingCategory[]>([]);
  const [dens, setDens] = useState<Den[]>([]);
  const [multiPack, setMultiPack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Save errors are shown next to their form (not in place of the page) so the
  // volunteer keeps what they typed and can correct it.
  const [laneError, setLaneError] = useState<string | null>(null);
  // Bumped after a successful save to remount the form with the server's values.
  const [categoryFormKey, setCategoryFormKey] = useState(0);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [multiplierError, setMultiplierError] = useState<string | null>(null);
  const { isAdmin } = useAdmin();

  useEffect(() => {
    Promise.all([getCompetitionConfig(), getVotingCategories()])
      .then(([cfg, categories]) => {
        showConfig(cfg);
        setDens(cfg.dens ?? []);
        setMultiPack(cfg.multiPack ?? false);
        // cats.categories is expected to be array of { name, description }
        log("Fetched voting categories:", categories);
        setVotingCategories(categories || []);
      })
      .catch(() => setError("Failed to load competition config"))
      .finally(() => setLoading(false));
  }, []);

  // Lanes and multipliers come from the same /competition/config response.
  function showConfig(cfg: CompetitionConfigData) {
    setConfig({ numLanes: cfg.numLanes, usableLanes: cfg.usableLanes });
    setMultipliers({ semifinalMultiplier: cfg.semifinalMultiplier, finalMultiplier: cfg.finalMultiplier });
  }

  async function handleVotingCategoriesUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const names = Array.from(form.querySelectorAll('[name^="category-name-"]')) as HTMLInputElement[];
    const descriptions = Array.from(form.querySelectorAll('[name^="category-description-"]')) as HTMLInputElement[];
    // Rows are paired with existing categories by position; the last row is the
    // "new category" row. Rows keep their server id so a rename is an edit.
    const rows = names.map((input, idx) => ({
      existing: votingCategories[idx] as VotingCategory | undefined,
      name: input.value.trim(),
      description: descriptions[idx]?.value.trim() || "",
    }));
    const saves = rows
      .filter(r => r.name)
      .map(r => ({ id: r.existing?.id, name: r.name, description: r.description }));
    // Clearing the name of an existing category asks to delete it. Never a silent side effect.
    const clearedRows = rows.filter(r => r.existing && !r.name);
    try {
      const toDelete: VotingCategory[] = [];
      if (clearedRows.length > 0) {
        const counts = await getVotingCategoryVoteCounts();
        for (const { existing } of clearedRows) {
          if (!existing) continue;
          const votes = counts[existing.id] ?? 0;
          const warning = votes > 0 ? ` This will also delete ${votes} vote${votes === 1 ? "" : "s"}.` : "";
          if (confirm(`Delete category "${existing.name}"?${warning} This cannot be undone.`)) toDelete.push(existing);
        }
      }
      await updateVotingCategories(saves);
      for (const cat of toDelete) await deleteVotingCategory(cat.id, cat.name);
      // Show what the server saved (real ids), not the local list.
      setVotingCategories(await getVotingCategories());
      setCategoryError(null);
      setCategoryFormKey((k) => k + 1);
    } catch (err) {
      setCategoryError(err instanceof Error ? err.message : "Failed to update voting categories");
      // Saves are sequential, so a failure part-way can leave some changes
      // saved. Refresh the list so it matches the server; the form keeps the
      // typed values. If the refresh fails too, keep the original error.
      try {
        setVotingCategories(await getVotingCategories());
      } catch {
        // ignore
      }
    }
  }

  async function handleConfigUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const numLanes = Number((form.numLanes as HTMLInputElement).value);
    const usableLanes = parseLaneList((form.usableLanes as HTMLInputElement).value);
    if (usableLanes === null) {
      setLaneError(LANE_LIST_FORMAT_MESSAGE);
      return;
    }
    try {
      showConfig(await updateConfiguration({ numLanes, usableLanes }));
      setLaneError(null);
    } catch (err) {
      setLaneError(err instanceof Error ? err.message : "Failed to update configuration");
    }
  }

  async function handleMultiplierUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const semi = Number((form.semifinal as HTMLInputElement).value);
    const final = Number((form.final as HTMLInputElement).value);
    try {
      // One request, so a rejected value can't leave the other one half-saved.
      showConfig(await updateMultipliers({ semifinalMultiplier: semi, finalMultiplier: final }));
      setMultiplierError(null);
    } catch (err) {
      setMultiplierError(err instanceof Error ? err.message : "Failed to update multipliers");
    }
  }

  if (loading) return <div className="text-center text-gray-500">Loading...</div>;
  if (error) return <div className="text-center text-red-500">{error}</div>;

  return (
    <div className="space-y-8">
      <MultiPackConfig initial={multiPack} />
      <DenConfig initial={dens} />
      <div className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
        <h2 className="text-xl font-bold mb-4">Voting Categories</h2>
        <div className="mb-4">
          <span className="font-bold">Current Categories:</span>
          <ul className="list-disc ml-6">
            {votingCategories.length === 0 ? <li className="font-mono">None</li> : votingCategories.map((cat, idx) => (
              <li key={idx}>
                <span className="font-mono">{cat.name}</span>
                {cat.description && <span className="text-gray-500 ml-2">({cat.description})</span>}
              </li>
            ))}
          </ul>
        </div>
        <form key={categoryFormKey} onSubmit={handleVotingCategoriesUpdate} className="space-y-2">
          <label className="block font-bold mb-2">Edit Voting Categories</label>
          <p data-testid="category-help" className="mb-2 text-sm text-gray-600">
            Edit a name or description and click Update to save it; votes are kept. To delete a category, clear its
            name and click Update. You&apos;ll be asked to confirm, and told how many votes will be deleted with it.
          </p>
          {votingCategories.map((cat, idx) => (
            <div key={idx} className="flex space-x-2 mb-2">
              <input
                name={`category-name-${idx}`}
                type="text"
                defaultValue={cat.name}
                placeholder="Category Name"
                className="border p-2 w-48"
                disabled={!isAdmin}
              />
              <input
                name={`category-description-${idx}`}
                type="text"
                defaultValue={cat.description}
                placeholder="Description"
                className="border p-2 w-64"
                disabled={!isAdmin}
              />
            </div>
          ))}
          {/* Add new category row */}
          <div className="flex space-x-2 mb-2">
            <input
              name={`category-name-${votingCategories.length}`}
              type="text"
              placeholder="New Category Name"
              className="border p-2 w-48"
              disabled={!isAdmin}
            />
            <input
              name={`category-description-${votingCategories.length}`}
              type="text"
              placeholder="New Description"
              className="border p-2 w-64"
              disabled={!isAdmin}
            />
          </div>
          <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700" disabled={!isAdmin}>Update</button>
          {categoryError && <p role="alert" className="text-red-600">{categoryError}</p>}
        </form>
      </div>
      <div className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
        <h2 className="text-xl font-bold mb-4">Lane Configuration</h2>
        <div data-testid="lane-help" className="mb-4 space-y-2 text-sm text-gray-600">
          <p>
            <strong>Total lanes</strong> sets how many cars move on: total × semifinal multiplier to the semifinal,
            total × final multiplier to the final. For example, 6 lanes with multipliers 2 and 1 sends 12 cars to the
            semifinal and 6 to the final. If a group has 12 or fewer cars, only 6 move on to the semifinal.
          </p>
          <p>
            <strong>Usable lanes</strong> sets which lanes heats use. Turning a lane off doesn&apos;t change how many
            cars move on. If they don&apos;t fit in one heat, cars are split evenly across heats, so 6 finalists on 5
            usable lanes race as two heats of 3.
          </p>
        </div>
        {config ? (
          <>
            <div className="mb-4">Total Lanes: <span className="font-mono">{config.numLanes}</span></div>
            <div className="mb-4">Usable Lanes: <span className="font-mono">{config.usableLanes?.join(", ")}</span></div>
            <form onSubmit={handleConfigUpdate} className="space-y-2">
              <label className="block font-bold">Update Lane Configuration</label>
              <input name="numLanes" type="number" min={1} max={6} defaultValue={config.numLanes} className="border p-2 w-24 mr-2" disabled={!isAdmin} />
              <input name="usableLanes" type="text" defaultValue={config.usableLanes?.join(", ")} className="border p-2 w-48 mr-2" disabled={!isAdmin} />
              <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700" disabled={!isAdmin}>Update</button>
              {laneError && <p role="alert" className="text-red-600">{laneError}</p>}
            </form>
          </>
        ) : (
          <div className="text-gray-500">Loading lane configuration...</div>
        )}
      </div>
      <div className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
        <h2 className="text-xl font-bold mb-4">Race Multipliers</h2>
        <p data-testid="multiplier-help" className="mb-4 text-sm text-gray-600">
          The semifinal multiplier times total lanes is how many cars move on to the semifinal; the final multiplier
          does the same for the final. If a group has that many cars or fewer, only one heat&apos;s worth (total lanes)
          moves on. The count is of all registered cars in the group, not just cars that finished the previous round.
        </p>
        {multipliers ? (
          <>
            <div className="mb-4">Semifinal Multiplier: <span className="font-mono">{multipliers.semifinalMultiplier}</span></div>
            <div className="mb-4">Final Multiplier: <span className="font-mono">{multipliers.finalMultiplier}</span></div>
            <form onSubmit={handleMultiplierUpdate} className="space-y-2">
              <label className="block font-bold">Update Multipliers</label>
              <input name="semifinal" type="number" min={1} max={10} defaultValue={multipliers.semifinalMultiplier} className="border p-2 w-24 mr-2" disabled={!isAdmin} />
              <input name="final" type="number" min={1} max={10} defaultValue={multipliers.finalMultiplier} className="border p-2 w-24 mr-2" disabled={!isAdmin} />
              <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700" disabled={!isAdmin}>Update</button>
              {multiplierError && <p role="alert" className="text-red-600">{multiplierError}</p>}
            </form>
          </>
        ) : (
          <div className="text-gray-500">Loading multipliers...</div>
        )}
      </div>
    </div>
  );
}
