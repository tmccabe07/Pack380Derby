import GuideNav from "@/components/help/GuideNav";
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
      <GuideNav />
      <article className="guide" dangerouslySetInnerHTML={{ __html: renderGuide(slug) }} />
    </div>
  );
}
