"use client";
import { useEffect, useId, useState } from "react";
import Image from "next/image";
import { CarInput, getCarImage } from "@/lib/api/cars";
import { Racer } from "@/lib/api/racers";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import { packLabel } from "@/lib/utils/packs";

interface CarFormProps {
  car: CarInput;
  onChange: (car: CarInput) => void;
  racer: Racer;
  hideSubmit?: boolean;
  // The edit page shows the racer's own fields, so the read-only summary is redundant.
  hideRacerSummary?: boolean;
  // Organizers can correct the number written on the car (#93).
  showCarNumber?: boolean;
  onSubmit?: () => void; // parent handles submit
}
export default function CarForm({ car, onChange, racer, hideSubmit, hideRacerSummary, showCarNumber, onSubmit }: CarFormProps) {
  // Ids tie each label to its input, for screen readers and getByLabel in tests.
  const nameId = useId();
  const weightId = useId();
  const numberId = useId();

  function handleChange<K extends keyof CarInput>(field: K, value: CarInput[K]) {
    onChange({ ...car, [field]: value });
  }

  const [imagePreview, setImagePreview] = useState<string>(car.image || "");

  const { multiPack } = useEntrySettings();
  const [imageError, setImageError] = useState<string | null>(null);

  useEffect(() => {
    setImagePreview(car.image || "");
  }, [car.image]);


  async function handleImageFile(file: File) {
    setImageError(null);
    if (!file.type.startsWith("image/")) {
      setImageError("File must be an image");
      return;
    }
    // Downsize image before converting to base64
    try {
      console.log("Downsizing image file...", file);
      const downsizedBase64 = await downsizeImageFile(file, 800, 600, 0.25); // max 800x600, 85% quality
      setImagePreview(downsizedBase64);
      console.log("Downsized image file...", downsizedBase64);

      onChange({ ...car, image: downsizedBase64 });
    } catch (error) {
      setImageError(`Failed to process image: ${error}`);
    }
  }

  // Helper to downsize image file to maxWidth x maxHeight and return base64 string
  async function downsizeImageFile(file: File, maxWidth: number, maxHeight: number, quality: number = 0.85): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      const reader = new FileReader();
      reader.onload = (e) => {
        img.onload = () => {
          const { width, height } = img;
          const scale = Math.min(maxWidth / width, maxHeight / height, 1);
          const newWidth = Math.round(width * scale);
          const newHeight = Math.round(height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = newWidth;
          canvas.height = newHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject("Failed to get canvas context");
          ctx.drawImage(img, 0, 0, newWidth, newHeight);
          // Use JPEG for best compression
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        };
        img.onerror = () => reject("Failed to load image");
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject("Failed to read file");
      reader.readAsDataURL(file);
    });
  }

  function removeImage() {
    setImagePreview("");
  onChange({ ...car, image: "" });
  }

  function handleInternalSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSubmit?.();
  }

  // When embedded (hideSubmit), the parent owns the <form>; nesting forms is invalid HTML and
  // would make Enter submit only this inner form (#115).
  const fields = (
    <>
        {showCarNumber && (
          <div>
            <label htmlFor={numberId} className="block text-sm font-bold mb-1">Car Number</label>
            <input
              id={numberId}
              type="number"
              min={1}
              step={1}
              data-testid="car-number-input"
              className="border p-2 w-full"
              value={car.carNumber ?? ""}
              onChange={(e) => handleChange("carNumber", e.target.value === "" ? undefined : parseInt(e.target.value, 10))}
              required
              aria-describedby={`${numberId}-hint`}
            />
            <p id={`${numberId}-hint`} className="text-xs text-gray-600 mt-1">The number written on the car. Cub, sibling and adult cars share one set of numbers, so each car needs its own.</p>
          </div>
        )}

        <div>
          <label htmlFor={nameId} className="block text-sm font-bold mb-1">Car Name</label>
          <input
            id={nameId}
            type="text"
            data-testid="car-name-input"
            className="border p-2 w-full"
            value={car.name}
            onChange={(e) => handleChange("name", e.target.value)}
            required
          />
        </div>

        <div>
          <label className="block text-sm font-bold mb-1">Car Image</label>
          {imagePreview ? (
            <div className="mb-2">
              <Image src={getCarImage(imagePreview)} alt={car.name || "Car"} width={160} height={120} className="h-32 w-auto object-cover rounded border" />
            </div>
          ) : (
            <div className="h-32 w-full flex items-center justify-center bg-gray-100 text-gray-500 rounded mb-2 border">No Image</div>
          )}
          <div className="flex items-center gap-4">
            <input
              type="file"
              accept="image/*"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleImageFile(f); }}
              className="text-sm"
            />
            {imagePreview && (
              <button type="button" onClick={removeImage} className="text-xs px-2 py-1 rounded bg-red-100 text-red-700 hover:bg-red-200">Remove</button>
            )}
          </div>
          {imageError && <div className="text-red-600 text-xs mt-1">{imageError}</div>}
        </div>

        {/* Don't show or allow changing the year. In future associate with a competition.
        <div>
          <label className="block text-sm font-bold mb-1">Year</label>
          <input
            type="number"
            className="border p-2 w-full"
            value={car.year}
            onChange={(e) => handleChange("year", parseInt(e.target.value))}
            required
          />
        </div> */}

        <div>
          <label htmlFor={weightId} className="block text-sm font-bold mb-1">Weight (oz)</label>
          <input
            id={weightId}
            type="number"
            inputMode="decimal"
            min={0.001}
            max={5}
            step={0.001}
            data-testid="car-weight-input"
            className="border p-2 w-full"
            value={car.weight}
            onChange={(e) => handleChange("weight", e.target.value)}
            // The server rejects a car without a weight, so say so up front.
            required
            aria-describedby={`${weightId}-hint`}
          />
          <p id={`${weightId}-hint`} className="text-xs text-gray-600 mt-1">Required. Ounces from weigh-in, at most 5.00.</p>
        </div>

        {!hideSubmit && (
          <button
            type="submit"
            className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700"
          >
            Save Car
          </button>
        )}
    </>
  );

  return (
    <>
      {!hideRacerSummary && <div className="mb-4 p-3 bg-gray-50 border rounded">
        <div><span className="font-bold">Racer:</span> {racer.name}</div>
        <div><span className="font-bold">Rank:</span> {racer.rank}</div>
        {multiPack && racer.pack && <div>{packLabel(racer.pack)}</div>}
        {!multiPack && racer.den && <div><span className="font-bold">Den:</span> {racer.den}</div>}
      </div>}
      {hideSubmit ? (
        <div className="space-y-4">{fields}</div>
      ) : (
        <form onSubmit={handleInternalSubmit} className="space-y-4">{fields}</form>
      )}
    </>
  );
}
