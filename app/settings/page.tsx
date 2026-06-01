"use client";

import { useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { Header } from "@/components/Header";

export default function SettingsPage() {
  const [modelProvider, setModelProvider] = useState("openai");
  const [modelName, setModelName] = useState("gpt-5.3-codex");
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [apiKey, setApiKey] = useState("");
  const [defaultSeverity, setDefaultSeverity] = useState("medium");
  const [deepSast, setDeepSast] = useState(false);
  const [dependencyAudit, setDependencyAudit] = useState(true);
  const [autoApplySafePatches, setAutoApplySafePatches] = useState(false);
  const [maxScanTime, setMaxScanTime] = useState("15m");

  return (
    <div className="flex flex-col h-screen w-screen bg-surface overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar activePage="settings" />
        <main className="flex-1 flex flex-col min-w-0 h-full relative z-10">
          <div className="flex-1 overflow-y-auto bg-background p-6 flex flex-col gap-6 pb-24">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end border-b border-outline-variant pb-4 gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="font-mono text-display-lg font-bold tracking-tight text-on-surface uppercase">
                  SETTINGS
                </h1>
                <p className="font-mono text-xs text-on-surface-variant">
                  Configure AI provider and default scan behavior.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 shrink-0">
                <button className="border border-outline-variant text-on-surface px-4 py-2 hover:bg-surface-variant font-mono text-xs font-bold tracking-widest transition-colors duration-150 rounded flex items-center gap-2">
                  <span className="material-symbols-outlined text-lg">refresh</span>
                  RESET
                </button>
                <button className="bg-primary text-on-primary px-4 py-2 font-mono text-xs font-bold tracking-widest hover:bg-primary-fixed-dim transition-colors duration-150 rounded flex items-center gap-2 shadow-[inset_0_0_8px_rgba(0,0,0,0.3)]">
                  <span className="material-symbols-outlined text-lg">save</span>
                  SAVE SETTINGS
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 bg-surface-container border border-outline-variant flex flex-col">
                <div className="p-panel-padding border-b border-outline-variant bg-surface-container-high flex items-center gap-2">
                  <span className="material-symbols-outlined text-outline text-lg">model_training</span>
                  <span className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase">
                    AI MODEL PROVIDER
                  </span>
                </div>

                <div className="p-panel-padding grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-2">
                    <span className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
                      Provider
                    </span>
                    <select
                      value={modelProvider}
                      onChange={(e) => setModelProvider(e.target.value)}
                      className="bg-surface border border-outline-variant text-on-surface px-3 py-2 font-mono text-sm rounded focus:outline-none focus:border-primary"
                    >
                      <option value="openai-compatible">OpenAI Compatible</option>
                      <option value="local">Local</option>
                      <option value="anthropic">Anthropic</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-2">
                    <span className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
                      Model
                    </span>
                    <input
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      className="bg-surface border border-outline-variant text-on-surface px-3 py-2 font-mono text-sm rounded focus:outline-none focus:border-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-2 md:col-span-2">
                    <span className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
                      Base URL
                    </span>
                    <input
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      className="bg-surface border border-outline-variant text-on-surface px-3 py-2 font-mono text-sm rounded focus:outline-none focus:border-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-2 md:col-span-2">
                    <span className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
                      API Key
                    </span>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder="sk-..."
                      className="bg-surface border border-outline-variant text-on-surface px-3 py-2 font-mono text-sm rounded focus:outline-none focus:border-primary"
                    />
                  </label>

                  <div className="md:col-span-2 pt-1">
                    <button className="border border-outline-variant text-on-surface px-4 py-2 hover:bg-surface-variant font-mono text-xs font-bold tracking-widest transition-colors duration-150 rounded flex items-center gap-2">
                      <span className="material-symbols-outlined text-lg">link</span>
                      TEST CONNECTION
                    </button>
                  </div>
                </div>
              </section>

              <section className="lg:col-span-5 bg-surface-container border border-outline-variant flex flex-col">
                <div className="p-panel-padding border-b border-outline-variant bg-surface-container-high flex items-center gap-2">
                  <span className="material-symbols-outlined text-outline text-lg">tune</span>
                  <span className="font-mono text-xs font-bold tracking-widest text-on-surface uppercase">
                    SCAN DEFAULT SETTINGS
                  </span>
                </div>

                <div className="p-panel-padding flex flex-col gap-4">
                  <label className="flex flex-col gap-2">
                    <span className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
                      Default Severity Threshold
                    </span>
                    <select
                      value={defaultSeverity}
                      onChange={(e) => setDefaultSeverity(e.target.value)}
                      className="bg-surface border border-outline-variant text-on-surface px-3 py-2 font-mono text-sm rounded focus:outline-none focus:border-primary"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-2">
                    <span className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
                      Max Scan Runtime
                    </span>
                    <select
                      value={maxScanTime}
                      onChange={(e) => setMaxScanTime(e.target.value)}
                      className="bg-surface border border-outline-variant text-on-surface px-3 py-2 font-mono text-sm rounded focus:outline-none focus:border-primary"
                    >
                      <option value="5m">5 minutes</option>
                      <option value="10m">10 minutes</option>
                      <option value="15m">15 minutes</option>
                      <option value="30m">30 minutes</option>
                      <option value="60m">60 minutes</option>
                    </select>
                  </label>

                  <div className="border-t border-outline-variant pt-4 flex flex-col gap-3">
                    <label className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs text-on-surface">Verbose logging</span>
                      <input
                        type="checkbox"
                        checked={deepSast}
                        onChange={(e) => setDeepSast(e.target.checked)}
                        className="h-4 w-4 accent-primary"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs text-on-surface">Dependency Check by Default</span>
                      <input
                        type="checkbox"
                        checked={dependencyAudit}
                        onChange={(e) => setDependencyAudit(e.target.checked)}
                        className="h-4 w-4 accent-primary"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs text-on-surface">Auto-apply Safe Patches</span>
                      <input
                        type="checkbox"
                        checked={autoApplySafePatches}
                        onChange={(e) => setAutoApplySafePatches(e.target.checked)}
                        className="h-4 w-4 accent-primary"
                      />
                    </label>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}