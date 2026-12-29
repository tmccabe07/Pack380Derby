"use client";

export default function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="bg-gray-700 text-white px-4 py-2 rounded hover:bg-gray-800">
      Print
    </button>
  );
}
