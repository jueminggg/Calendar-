"use client";

import { useState } from "react";
import { postJson } from "@/lib/http";
import { parseIcsFile, type IcsParseResult } from "@/lib/ics-import";

function formatWhen(event: IcsParseResult["events"][number]): string {
  const start = new Date(event.startAt);
  const date = start.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  if (event.allDay) return `${date}, all day`;
  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${date}, ${time(start)} – ${time(new Date(event.endAt))}`;
}

export default function ImportFileModal({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const [parsed, setParsed] = useState<IcsParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setParsed(null);
    try {
      const result = parseIcsFile(await file.text());
      setParsed(result);
      if (result.events.length === 0) setError("No events to import were found in that file.");
    } catch {
      setError("Couldn't read that file. Choose a calendar file ending in .ics.");
    }
  }

  async function handleImport() {
    if (!parsed) return;
    setError(null);
    setImporting(true);
    try {
      const result = await postJson<{ count: number; skipped: number }>("/api/events/import", {
        source: "ics",
        events: parsed.events,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const { count, skipped } = result.data;
      window.alert(`Added ${count} event(s).${skipped ? ` Skipped ${skipped} already in your calendar.` : ""}`);
      onImported();
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-30 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-lg bg-white dark:bg-gray-900 shadow-xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Import calendar file</h2>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600 text-xl leading-none">
            &times;
          </button>
        </div>

        <input
          type="file"
          accept=".ics,text/calendar"
          aria-label="Calendar file"
          onChange={handleFile}
          className="block w-full text-sm"
        />

        {error && (
          <div className="rounded-md bg-red-50 text-red-700 text-sm px-3 py-2 dark:bg-red-950 dark:text-red-300">
            {error}
          </div>
        )}

        {parsed && parsed.skippedRecurring > 0 && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {parsed.skippedRecurring} repeating event(s) can&apos;t be imported and will be left out.
          </p>
        )}

        {parsed && parsed.events.length > 0 && (
          <>
            <ul className="max-h-[45vh] overflow-y-auto rounded-md border border-gray-200 dark:border-gray-800 divide-y divide-gray-200 dark:divide-gray-800">
              {parsed.events.map((event, i) => (
                <li key={i} className="px-3 py-2 text-sm">
                  <div className="font-medium">{event.title}</div>
                  <div className="text-xs text-gray-500">{formatWhen(event)}</div>
                </li>
              ))}
            </ul>
            <button
              onClick={handleImport}
              disabled={importing}
              className="w-full rounded-md bg-teal-700 text-white hover:bg-teal-800 py-2 text-sm font-medium disabled:opacity-50"
            >
              {importing ? "Adding…" : `Add ${parsed.events.length} event(s)`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
