"use client";

import { AlertTriangle, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { site } from "@/config/site";
import {
  createBackup,
  entriesToCsv,
  exportFileName,
  HOUR_LIMITS,
  type HourLog,
  planRestore,
  type RestorePlan,
} from "@/lib/hours";

type Confirmable = Extract<RestorePlan, { ok: true }>;

/** Saves text as a file through a temporary link. Nothing leaves the browser. */
export function downloadText(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function describe(entries: number, hasGoal: boolean) {
  return `${entries.toLocaleString("en-US")} ${entries === 1 ? "entry" : "entries"}${hasGoal ? " and a goal" : ""}`;
}

function formatExportedAt(iso: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: site.timeZone }).format(new Date(iso));
}

/** CSV export, JSON backup, and restore from a backup (confirmed before replacing anything). */
export function HourData({
  log,
  today,
  onRestore,
  onMessage,
}: {
  log: HourLog;
  today: string;
  /** Replaces the whole log. Returns false if it couldn't be applied. */
  onRestore: (next: HourLog, summary: string) => boolean;
  onMessage: (tone: "success" | "error", text: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<Confirmable | null>(null);
  const hasEntries = log.entries.length > 0;
  const hasData = hasEntries || log.goal !== null;

  useEffect(() => {
    if (pending) cancelRef.current?.focus();
  }, [pending]);

  function downloadCsv() {
    // The byte-order mark helps Excel read accented characters correctly.
    downloadText(exportFileName(today, "csv"), `﻿${entriesToCsv(log.entries)}`, "text/csv;charset=utf-8");
    onMessage("success", `Downloaded a CSV of ${describe(log.entries.length, false)}.`);
  }

  function downloadBackup() {
    downloadText(exportFileName(today, "json"), createBackup(log, new Date()), "application/json");
    onMessage("success", "Downloaded a backup. Keep it somewhere safe, like your email or cloud drive.");
  }

  async function chooseFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so choosing the same file again still triggers a change
    setPending(null);
    if (!file) return;
    if (file.size > HOUR_LIMITS.maxBackupLength) {
      onMessage("error", "That file is too large to be a VolunLocate hours backup. Nothing was changed.");
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      onMessage("error", "That file couldn't be opened. Nothing was changed.");
      return;
    }
    const plan = planRestore(log, text);
    if (!plan.ok) {
      onMessage("error", plan.error);
      return;
    }
    if (plan.needsConfirmation) setPending(plan);
    else apply(plan);
  }

  function apply(plan: Confirmable) {
    setPending(null);
    onRestore(plan.next, `Restored ${describe(plan.incoming, plan.next.goal !== null)} from the backup.`);
  }

  const button =
    "flex items-center justify-center gap-2 rounded-full border border-line px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";

  return (
    <section aria-labelledby="data-heading" className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <h2 id="data-heading" className="text-lg font-semibold text-ink">
        Export and backup
      </h2>
      <p className="mt-1 text-sm text-muted">
        Download a CSV for a spreadsheet or to share with a coordinator. Download a backup now and then, so you
        can restore your hours if this browser&apos;s data is cleared or you switch devices.
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <button type="button" onClick={downloadCsv} disabled={!hasEntries} className={button}>
          <FileSpreadsheet aria-hidden className="size-4" />
          Download CSV
        </button>
        <button type="button" onClick={downloadBackup} disabled={!hasData} className={button}>
          <Download aria-hidden className="size-4" />
          Download backup
        </button>
        <button type="button" onClick={() => fileInput.current?.click()} className={button}>
          <Upload aria-hidden className="size-4" />
          Restore backup
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          onChange={chooseFile}
          tabIndex={-1}
          aria-hidden
          className="hidden"
        />
      </div>
      {!hasData && <p className="mt-2 text-xs text-muted">Downloads become available once you add an entry.</p>}

      {pending && (
        <div role="alertdialog" aria-labelledby="restore-title" aria-describedby="restore-detail" className="mt-4 rounded-xl bg-warn-soft p-4 text-sm">
          <p id="restore-title" className="flex items-start gap-2 font-semibold text-warn">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            Replace the hours in this browser?
          </p>
          <div id="restore-detail" className="mt-2 space-y-1 text-ink">
            <p>
              This browser has {describe(pending.current.entries, pending.current.hasGoal)}. The backup
              {pending.exportedAt ? ` from ${formatExportedAt(pending.exportedAt)}` : ""} has{" "}
              {describe(pending.incoming, pending.next.goal !== null)}.
            </p>
            <p>Restoring replaces everything here. It doesn&apos;t merge, and it can&apos;t be undone.</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => apply(pending)}
              className="rounded-full bg-warn px-4 py-2 font-medium text-bg hover:opacity-90"
            >
              Replace with backup
            </button>
            <button
              type="button"
              onClick={downloadBackup}
              className="rounded-full border border-line bg-surface px-4 py-2 font-medium text-ink hover:bg-surface-muted"
            >
              Download current data first
            </button>
            <button
              ref={cancelRef}
              type="button"
              onClick={() => {
                setPending(null);
                onMessage("success", "Restore canceled. Nothing was changed.");
              }}
              className="rounded-full border border-line bg-surface px-4 py-2 font-medium text-ink hover:bg-surface-muted"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
