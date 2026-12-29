"use client";

import Link from "next/link";
import PrintButton from "@/components/help/PrintButton";
import { useAdmin } from "@/hooks/useAdmin";

/** Buttons above a guide, left off the printed page. Only organizers need the full list. */
export default function GuideNav() {
  const { isAdmin } = useAdmin();
  return (
    <div className="print:hidden mb-4 flex gap-4">
      <PrintButton />
      {isAdmin && <Link href="/help" className="px-4 py-2 text-blue-600 hover:underline">All guides</Link>}
      <Link href="/" className="px-4 py-2 text-blue-600 hover:underline">Back to the app</Link>
    </div>
  );
}
