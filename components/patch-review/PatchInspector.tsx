"use client";

interface Patch {
  id: string;
  title: string;
  filesChanged: number;
  author: string;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
}

export function PatchInspector({
  patch,
  onApprove,
  onReject,
}: {
  patch: Patch;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <div className="bg-surface-container border border-outline-variant flex flex-col h-full">
      <div className="p-3 border-b border-outline-variant bg-surface-container-high flex items-center gap-2">
        <span className="material-symbols-outlined text-outline text-lg">integration_instructions</span>
        <div className="flex flex-col">
          <div className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase">Patch Inspector</div>
          <div className="text-xs text-on-surface-variant">{patch.title} • {patch.author}</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div>
          <div className="font-mono text-xs font-bold text-on-surface-variant uppercase mb-2">Unified Diff</div>
          <div className="bg-surface border border-outline-variant font-mono text-xs overflow-auto rounded">
            <div className="px-3 py-2">
              <pre className="whitespace-pre-wrap text-[13px]">
{`/* Diff (simplified) */
void authenticate_user(char *input) {
    char buffer[256];
    /* original: strcpy(buffer, input); */
    strncpy(buffer, input, sizeof(buffer)-1);
    buffer[sizeof(buffer)-1] = '\0';
}
`}
              </pre>
            </div>
          </div>
        </div>

        <div>
          <div className="font-mono text-xs font-bold text-on-surface-variant uppercase mb-2">Reviewer Notes</div>
          <textarea className="w-full min-h-[120px] bg-surface p-3 border border-outline-variant rounded text-sm text-on-surface-variant" placeholder="Add notes or feedback for this patch..."></textarea>
        </div>
      </div>

      <div className="p-3 border-t border-outline-variant bg-surface-container-high flex justify-end gap-3 shrink-0">
        <button onClick={onReject} className="border border-outline-variant text-on-surface px-4 py-2 hover:bg-surface-variant font-mono text-xs font-bold uppercase transition-colors rounded flex items-center gap-2">
          <span className="material-symbols-outlined text-lg">close</span>
          Reject
        </button>
        <button onClick={onApprove} className="bg-secondary text-on-secondary px-4 py-2 font-mono text-xs font-bold uppercase hover:bg-secondary-fixed transition-colors flex items-center gap-2 rounded shadow-[inset_0_0_8px_rgba(0,0,0,0.2)]">
          <span className="material-symbols-outlined text-lg">check</span>
          Approve Patch
        </button>
      </div>
    </div>
  );
}
