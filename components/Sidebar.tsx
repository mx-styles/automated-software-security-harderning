"use client";

interface SidebarProps {
  activePage?: "dashboard" | "scan" | "new-scan" | "results" | "patch-review" | "verification" | "settings";
}

export function Sidebar({ activePage = "dashboard" }: SidebarProps) {
  return (
    <aside className="hidden md:flex bg-surface-container dark:bg-surface-container h-full w-56 flex-col border-r border-outline-variant z-20 flex-shrink-0 transition-transform duration-300">
      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-1 px-2 py-4">
        {/* Dashboard */}
        <a
          href="/"
          className={`flex items-center gap-3 py-3 px-4 border-l-2 transition-all ${
            activePage === "dashboard"
              ? "bg-primary-container/10 text-primary border-primary scale-[0.99]"
              : "text-on-surface-variant border-transparent hover:bg-surface-variant hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-xl">dashboard</span>
          <span className="text-xs font-bold tracking-widest font-mono uppercase">
            Dashboard
          </span>
        </a>

        {/* New Scan */}
        <a
          href="/new-scan"
          className={`flex items-center gap-3 py-3 px-4 border-l-2 transition-all ${
            activePage === "new-scan"
              ? "bg-primary-container/10 text-primary border-primary scale-[0.99]"
              : "text-on-surface-variant border-transparent hover:bg-surface-variant hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-xl">add_box</span>
          <span className="text-xs font-bold tracking-widest font-mono uppercase">
            New Scan
          </span>
        </a>

        {/* Findings (Scan Results) */}
        <a
          href="/scan-results"
          className={`flex items-center gap-3 py-3 px-4 border-l-2 transition-all ${
            activePage === "results"
              ? "bg-primary-container/10 text-primary border-primary scale-[0.99]"
              : "text-on-surface-variant border-transparent hover:bg-surface-variant hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-xl">search</span>
          <span className="text-xs font-bold tracking-widest font-mono uppercase">
            Findings
          </span>
        </a>

        {/* Patch Review */}
        <a
          href="/patch-review"
          className={`flex items-center gap-3 py-3 px-4 border-l-2 transition-all ${
            activePage === "patch-review"
              ? "bg-primary-container/10 text-primary border-primary scale-[0.99]"
              : "text-on-surface-variant border-transparent hover:bg-surface-variant hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-xl">policy</span>
          <span className="text-xs font-bold tracking-widest font-mono uppercase">
            Patch Review
          </span>
        </a>

        {/* Verification */}
        <a
          href="/verification"
          className={`flex items-center gap-3 py-3 px-4 border-l-2 transition-all ${
            activePage === "verification"
              ? "bg-primary-container/10 text-primary border-primary scale-[0.99]"
              : "text-on-surface-variant border-transparent hover:bg-surface-variant hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-xl">fact_check</span>
          <span className="text-xs font-bold tracking-widest font-mono uppercase">
            Verification
          </span>
        </a>

        {/* Settings */}
        <a
          href="/settings"
          className={`flex items-center gap-3 py-3 px-4 border-l-2 transition-all ${
            activePage === "settings"
              ? "bg-primary-container/10 text-primary border-primary scale-[0.99]"
              : "text-on-surface-variant border-transparent hover:bg-surface-variant hover:text-on-surface"
          }`}
        >
          <span className="material-symbols-outlined text-xl">settings</span>
          <span className="text-xs font-bold tracking-widest font-mono uppercase">
            Settings
          </span>
        </a>
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-outline-variant mt-auto">
        <div className="flex items-center gap-3 text-outline py-2 px-4">
          <span className="material-symbols-outlined text-base">
            terminal
          </span>
          <span className="text-xs font-mono font-medium">v2.4.1</span>
        </div>
      </div>
    </aside>
  );
}
