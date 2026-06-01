"use client";

import { useEffect, useRef, useState } from "react";

export interface LogLine {
  time: string;
  text: string;
  type: "normal" | "section" | "warning" | "critical" | "error" | "info" | "active" | "ai";
}

type ExecutionLogProps = {
  logLines?: LogLine[];
  stageName?: string;
};

const defaultLogLines: LogLine[] = [
  { time: "14:02:01", text: "INIT SCAN ID SC-20240891", type: "normal" },
  { time: "14:02:01", text: "WAITING FOR SCAN JOB...", type: "active" },
];

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export function ExecutionLog({ logLines = defaultLogLines, stageName }: ExecutionLogProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Auto-scroll to bottom
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logLines]);

  // Ora-like spinner frames (terminal-friendly)
  const [spinnerIndex, setSpinnerIndex] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setSpinnerIndex((i) => (i + 1) % SPINNER_FRAMES.length);
    }, 80);
    return () => clearInterval(t);
  }, []);

  const getLineColor = (type: string) => {
    switch (type) {
      case "critical":
      case "error":
        return "text-error font-bold";
      case "warning":
        return "text-amber-400 font-bold";
      case "info":
        return "text-sky-300";
      case "active":
        return "text-primary-fixed block mt-2";
      case "ai":
        return "text-primary/80";
      case "section":
        return "text-secondary-fixed-dim/70";
      default:
        return "text-secondary-fixed-dim/70";
    }
  };

  return (
    <div className="lg:w-[28rem] xl:w-[32rem] shrink-0 flex flex-col border border-outline-variant bg-surface-container rounded min-w-0">
      {/* Header */}
      <div className="px-3 py-2 border-b border-outline-variant bg-surface-container-highest flex justify-between items-center shrink-0">
        <div className="flex items-center gap-2 text-on-surface">
          <span className="material-symbols-outlined text-base">
            terminal
          </span>
          <span className="text-xs font-bold tracking-widest font-mono uppercase">
            Live Execution Log
          </span>
        </div>
        <button className="text-on-surface-variant hover:text-primary transition-colors">
          <span className="material-symbols-outlined text-lg">
            open_in_full
          </span>
        </button>
      </div>

      {/* Log Content */}
      <div
        ref={scrollRef}
        className="flex-1 bg-black p-4 overflow-y-auto overflow-x-hidden relative font-mono text-xs leading-relaxed"
        style={{ backgroundColor: "#0a0a0c" }}
      >
        {/* Terminal glow edge effect */}
        <div className="absolute inset-0 shadow-[inset_0_0_20px_rgba(0,0,0,0.8)] pointer-events-none z-10"></div>

        {/* Log lines */}
        <div className="relative z-0">
          {logLines.map((line, index) => (
            <div key={index} className={`${getLineColor(line.type)} grid grid-cols-[5.25rem_minmax(0,1fr)] items-start whitespace-pre-wrap break-words`}>
              <span className="text-outline-variant shrink-0">[{line.time}]</span>
              <span>{line.text}</span>
            </div>
          ))}
          <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-start mt-1">
            <span aria-hidden="true" className="text-outline-variant shrink-0">[--:--:--]</span>
            <span className="inline-flex items-center text-primary font-bold">
              <span className="mr-2">{SPINNER_FRAMES[spinnerIndex]}</span>
              <span className="text-on-surface-variant text-xs">{stageName ?? "running"}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
