"use client";

interface Patch {
  id: string;
  title: string;
  filesChanged: number;
  author: string;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
}

export function PatchSummary({ patches }: { patches: Patch[] }) {
  const total = patches.length;
  const pending = patches.filter((p) => p.status === "pending").length;
  const approved = patches.filter((p) => p.status === "approved").length;
  const rejected = patches.filter((p) => p.status === "rejected").length;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-outline-variant border border-outline-variant w-full">
      <div className="bg-surface-container p-3 flex flex-col justify-between">
        <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">Total Patches</div>
        <div className="font-mono text-display-md font-bold text-on-surface mt-2">{total}</div>
        <div className="text-xs text-on-surface-variant mt-2">Last 24 hours</div>
      </div>

      <div className="bg-surface-container p-3 flex flex-col justify-between">
        <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">Pending Review</div>
        <div className="font-mono text-display-md font-bold text-error mt-2">{pending}</div>
        <div className="text-xs text-on-surface-variant mt-2">Requires human approval</div>
      </div>

      <div className="bg-surface-container p-3 flex flex-col justify-between">
        <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">Approved</div>
        <div className="font-mono text-display-md font-bold text-secondary mt-2">{approved}</div>
        <div className="text-xs text-on-surface-variant mt-2">Ready to apply</div>
      </div>

      <div className="bg-surface-container p-3 flex flex-col justify-between">
        <div className="font-mono text-xs font-bold tracking-widest text-outline uppercase">Rejected</div>
        <div className="font-mono text-display-md font-bold text-outline mt-2">{rejected}</div>
        <div className="text-xs text-on-surface-variant mt-2">Requires rework</div>
      </div>
    </div>
  );
}
