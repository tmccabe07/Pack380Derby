import Layout from "@/components/Layout";
import { INDEX_SLUG, renderGuide } from "@/lib/guides";

export default function HelpPage() {
  return (
    <Layout>
      <div className="guide max-w-3xl" dangerouslySetInnerHTML={{ __html: renderGuide(INDEX_SLUG) }} />
    </Layout>
  );
}
