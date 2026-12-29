"use client";

import Layout from "@/components/Layout";
import DashboardCard from "@/components/DashboardCard";
import { useDashboardData } from "@/hooks/useDashboardData";
import DivisionCard from "@/components/results/DivisionCard";
import { RacerType } from "@/lib/api/racers";
import RacerLoginSelect from "@/components/racers/RacerLoginSelect";
import RacerDashboardDetails from "@/components/racers/RacerDashboardDetails";
import TeamStandingsSection from "@/components/results/TeamStandingsSection";
import PackFilter from "@/components/results/PackFilter";
import { useState } from "react";

export default function Home() {
  const { data, loading, refreshing, error, lastUpdated } = useDashboardData();
  const [pack, setPack] = useState("");

  return (
    <Layout>
      <h1 className="text-3xl font-bold mb-2">Dashboard</h1>

      <div className="flex items-center text-sm text-gray-500 mb-6">
        {refreshing ? (
          <span className="flex items-center">
            <span className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-gray-500 mr-2"></span>
            Updating...
          </span>
        ) : lastUpdated ? (
          <span>Last updated: {lastUpdated.toLocaleTimeString()}</span>
        ) : (
          <span>Loading data...</span>
        )}
      </div>

      {loading ? (
        <div className="text-center text-gray-600">Loading dashboard...</div>
      ) : error ? (
        <div className="text-center text-red-600">{error}</div>
      ) : (
        <>
            <RacerLoginSelect />
            <RacerDashboardDetails />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <DashboardCard title="Cars" count={data.cars} href="/cars" />
            <DashboardCard title="Racers" count={data.racers} href="/racers" />
          </div>

          {/* One card of standings per division (#202) */}
          <PackFilter value={pack} onChange={setPack} />
          <div className="space-y-6 mb-8">
            <DivisionCard racerType={RacerType.CUB} packFilter={pack} />
            <DivisionCard racerType={RacerType.SIBLING} packFilter={pack} />
            <DivisionCard racerType={RacerType.ADULT} packFilter={pack} />
          </div>

          {/* Den and rank standings (#108) */}
          <TeamStandingsSection showDenRank />


        </>
      )}
    </Layout>
  );
}
