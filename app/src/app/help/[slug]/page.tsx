import Link from "next/link";
import PrintButton from "@/components/help/PrintButton";
import { guideSlugs, renderGuide } from "@/lib/guides";

// All guides are built ahead of time; any other address is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return guideSlugs().map((slug) => ({ slug }));
}

/** One printable guide, without the sidebar so it prints as a clean page. */
export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <div className="p-8 max-w-3xl mx-auto print:p-0 print:max-w-none">
      <div className="print:hidden mb-4 flex gap-4">
        <PrintButton />
        <Link href="/help" className="px-4 py-2 text-blue-600 hover:underline">All guides</Link>
        <Link href="/" className="px-4 py-2 text-blue-600 hover:underline">Back to the app</Link>
      </div>
      <article className="guide" dangerouslySetInnerHTML={{ __html: renderGuide(slug) }} />
    </div>
  );
}
