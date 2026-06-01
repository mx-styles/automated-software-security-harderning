"use client";

import { useEffect, useReducer } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { MetricsCards, type MetricsData } from "./MetricsCards";
import { ScanProgressPanel, type ActiveTaskData } from "./ScanProgressPanel";
import { RecentScansTable, type RecentScanEntry } from "./RecentScansTable";
import { VulnerabilityChart, type VulnerabilityCategory } from "./VulnerabilityChart";

interface DashboardData {
  metrics: MetricsData;
  recentScans: RecentScanEntry[];
  vulnerabilities: VulnerabilityCategory[];
  activeTask: ActiveTaskData | null;
}

interface State {
  data: DashboardData | null;
  loading: boolean;
}

type Action =
  | { type: "FETCH_SUCCESS"; payload: DashboardData }
  | { type: "FETCH_ERROR" }
  | { type: "INIT" };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "INIT":
      return { ...state, loading: true };
    case "FETCH_SUCCESS":
      return { data: action.payload, loading: false };
    case "FETCH_ERROR":
      return { ...state, loading: false };
    default:
      return state;
  }
}

export function Dashboard() {
  const router = useRouter();
  const [{ data, loading }, dispatch] = useReducer(reducer, {
    data: null,
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      try {
        const response = await fetch("/api/dashboard");

        if (!response.ok) {
          throw new Error("Failed to fetch dashboard data");
        }

        const json = await response.json();

        if (!cancelled) {
          dispatch({ type: "FETCH_SUCCESS", payload: json });
        }
      } catch {
        if (!cancelled) {
          dispatch({ type: "FETCH_ERROR" });
        }
      }
    }

    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  async function handleSelectScan(taskId: string) {
    try {
      const response = await fetch(`/api/task/${encodeURIComponent(taskId)}/result`);

      if (!response.ok) {
        return;
      }

      const { scanResult } = await response.json();

      if (scanResult) {
        window.sessionStorage.setItem("latest-scan-result", JSON.stringify(scanResult));
        router.push("/scan-results");
      }
    } catch {
      // ignore navigation errors
    }
  }

  return (
    <div className="flex flex-col h-screen w-screen bg-surface overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar activePage="dashboard" />
        <main className="flex-1 flex flex-col min-w-0 relative z-10">
          <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
          <section className="flex flex-col gap-1 flex-shrink-0">
            <h3 className="font-mono text-xs font-bold tracking-widest text-outline uppercase">
              SECURITY OVERVIEW
            </h3>
            <p className="text-base font-semibold text-on-surface">
              System Status & Recent Activity
            </p>
          </section>

          <div className="flex-shrink-0">
            <MetricsCards metrics={data?.metrics ?? null} loading={loading} />
          </div>

          <div className="flex-shrink-0">
            <ScanProgressPanel activeTask={data?.activeTask ?? null} loading={loading} />
          </div>

          <section className="grid grid-cols-1 xl:grid-cols-3 gap-4 flex-1 min-h-0 pb-8">
            <RecentScansTable scans={data?.recentScans ?? []} loading={loading} onSelectScan={handleSelectScan} />
            <VulnerabilityChart vulnerabilities={data?.vulnerabilities ?? []} loading={loading} />
          </section>
          </div>
        </main>
      </div>
    </div>
  );
}
