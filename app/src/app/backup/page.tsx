"use client";
import Layout from "@/components/Layout";
import BackupTools from "@/components/admin/BackupTools";
import { useAdmin } from "@/hooks/useAdmin";

export default function BackupPage() {
  // The API returns 403 to participants, so anyone who types the address
  // gets a message instead of tools that can't work for them.
  const { isAdmin } = useAdmin();

  return (
    <Layout>
      <div className="max-w-3xl mx-auto mt-10 space-y-6">
        <h1 className="text-3xl font-bold">Backup and Export</h1>
        {isAdmin ? <BackupTools /> : <div className="text-center text-red-600">Organizer access required.</div>}
      </div>
    </Layout>
  );
}
