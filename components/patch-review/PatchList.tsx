"use client";

interface Patch {
  id: string;
  title: string;
  filesChanged: number;
  author: string;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
}

export function PatchList({
  patches,
  selectedId,
  onSelect,
  onApprove,
  onReject,
  className,
}: {
  patches: Patch[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  className?: string;
}) {
  return (
    <div className={`${className ?? ""} bg-surface-container border border-outline-variant flex flex-col overflow-hidden`}>
      <div className="p-3 border-b border-outline-variant bg-surface-container-high shrink-0 flex items-center justify-between">
        <span className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase">Pending Patches</span>
        <span className="font-mono text-xs text-on-surface-variant">Sort: Newest</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {patches.map((p) => (
          <div key={p.id} className={`p-3 border-b border-outline-variant cursor-pointer ${selectedId === p.id ? "bg-surface" : "bg-surface-container"}`} onClick={() => onSelect(p.id)}>
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-3">
                <div className={`p-1 rounded border flex items-center justify-center ${p.status === "approved" ? "border-secondary/30 bg-secondary/10" : p.status === "rejected" ? "border-error/30 bg-error/10" : "border-outline-variant bg-surface-variant"}`}>
                  <span className="material-symbols-outlined text-lg">{p.status === "approved" ? "check_circle" : p.status === "rejected" ? "cancel" : "pending"}</span>
                </div>
                <div>
                  <h3 className="font-mono text-sm font-bold text-on-surface">{p.title}</h3>
                  <div className="text-xs text-on-surface-variant">{p.author} • {p.filesChanged} files</div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <div className="font-mono text-xs text-outline">{new Date(p.createdAt).toLocaleString()}</div>
                <div className="flex gap-2 mt-2">
                  <button onClick={(e) => { e.stopPropagation(); onApprove(p.id); }} className="bg-secondary text-on-secondary px-3 py-1 text-xs rounded">Approve</button>
                  <button onClick={(e) => { e.stopPropagation(); onReject(p.id); }} className="border border-outline-variant px-3 py-1 text-xs rounded">Reject</button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
