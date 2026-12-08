// The file field and the drop target — the single way data comes into the app.
// Nothing here reads, parses or writes until a file arrives, and reading always
// resolves into exactly one of two dialogs, never a silent no-op and never a
// write. Import is never disabled: it is the recovery path.
import { Download, FileText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '../../components/ui/Button';
import {
  classifyImportFiles,
  diffBackup,
  rowsRejection,
  validateImport,
} from '@quirenote/core/backup/import';
import { importParts } from '@quirenote/core/backup/parts';
import { todayIso } from '@quirenote/core/dates';
import { useExportState } from '../../hooks/queries';
import { csvTablesOf } from '../../lib/backup';
import { fileRejection, importToasts } from './import-labels';
import { ImportDialog, type ImportAttempt } from './ImportDialog';
import type { FileRejectionCode } from '@quirenote/core/backup/import';
import { useT } from '../../i18n/useT';

/** A file-level rejection is transient — it clears on the next attempt too. */
const REJECTION_MS = 5000;
// The line fades out before it unmounts, committed on a timer, never `animationend`: a throttled
// tab never fires that event (*Interaction rules*).
const REJECTION_EXIT_MS = 220;

export function ImportRow() {
  const t = useT();
  const exportState = useExportState();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [reading, setReading] = useState<string | null>(null);
  // Numbered, so the same file refused again is a new refusal: the line enters again and its time
  // starts over.
  const [rejection, setRejection] = useState<{ code: FileRejectionCode; n: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [attempt, setAttempt] = useState<ImportAttempt | null>(null);
  const [open, setOpen] = useState(false);
  // A fresh session key per attempt resets the dialog's state while a closed
  // dialog stays mounted through its exit.
  const [session, setSession] = useState(0);

  useEffect(() => {
    if (!rejection || leaving) return;
    const timer = setTimeout(() => setLeaving(true), REJECTION_MS);
    return () => clearTimeout(timer);
  }, [rejection, leaving]);

  useEffect(() => {
    if (!leaving) return;
    // Under reduced motion there is no fade to wait for, so the line's space goes with it.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(
      () => {
        setRejection(null);
        setLeaving(false);
      },
      reduce ? 0 : REJECTION_EXIT_MS,
    );
    return () => clearTimeout(timer);
  }, [leaving]);

  async function handleFiles(files: File[]) {
    if (rejection) setLeaving(true);
    const classified = classifyImportFiles(files.map((f) => ({ name: f.name, size: f.size })));
    if (!classified.ok) {
      // A new refusal replaces the line in place, whether or not the old one was leaving.
      setRejection((r) => ({ code: classified.code, n: (r?.n ?? 0) + 1 }));
      setLeaving(false);
      return;
    }
    const [file] = files;
    setReading(file.name);
    try {
      const text = await file.text();
      const validation = validateImport(text);
      if (!validation.ok) {
        setAttempt({ kind: 'report', name: file.name, rejection: validation.rejection });
      } else {
        // THE ROWS THE API WOULD REFUSE, found before anything is sent: a part it refuses stages
        // nothing, and the import could then never be committed.
        const plan = await importParts(validation.envelope);
        if (!plan.ok) {
          setAttempt({ kind: 'report', name: file.name, rejection: rowsRejection(plan.issues) });
        } else {
          // Read fresh from the API rather than off a cached query: the diff is what the user is
          // about to authorise.
          const state = await exportState.mutateAsync();
          setAttempt({
            kind: 'preview',
            name: file.name,
            envelope: validation.envelope,
            plan,
            diff: diffBackup(csvTablesOf(state), validation.envelope, { today: todayIso() }),
            etag: state.etag,
          });
        }
      }
      setSession((s) => s + 1);
      setOpen(true);
    } catch {
      toast.error(importToasts(t).failed);
    } finally {
      setReading(null);
    }
  }

  function pick() {
    // Clearing the value first so re-picking the same file still fires change.
    if (inputRef.current) inputRef.current.value = '';
    inputRef.current?.click();
  }

  const busy = reading !== null;

  return (
    <div>
      <div className="text-body font-semibold">{t.importing.row.title}</div>
      <div className="mt-[3px] max-w-[520px] text-small text-muted">{t.importing.row.helper}</div>

      {/* SOLID border, never dashed: a dashed affordance would read as a machine's
          guess. The panel is a container, not a pressable, and adds no second tab stop
          — drop is a pointer-only enhancement. It still wears the control-boundary
          rank, because the copy says WHAT and only this border says WHERE. */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false);
        }}
        onDrop={(e) => {
          // Without this the browser navigates the tab to the dropped file.
          e.preventDefault();
          setDragOver(false);
          if (!busy) void handleFiles(Array.from(e.dataTransfer.files));
        }}
        className={`mt-3 flex flex-col items-center gap-1.5 rounded-2xl border p-5 text-center transition-control duration-150 max-sm:p-4 ${
          dragOver ? 'border-ink bg-hairline' : 'border-field-border bg-panel hover:border-muted'
        }`}
      >
        {busy ? (
          <>
            <FileText size={16} strokeWidth={2.25} className="text-muted opacity-75" />
            {/* Long names truncate in the MIDDLE and the line never wraps. */}
            <div className="max-w-full animate-pulse truncate text-body opacity-70 [animation-duration:1.2s]">
              {t.importing.row.reading(middleTruncate(reading))}
            </div>
          </>
        ) : (
          <>
            <Download
              size={16}
              strokeWidth={2.25}
              className={dragOver ? 'text-ink' : 'text-muted'}
            />
            <div className={`text-body ${dragOver ? 'font-semibold' : ''}`}>
              {dragOver ? t.importing.row.dragLine : t.importing.row.dropLine}
            </div>
            <div className="text-small text-muted">{t.importing.row.dropHint}</div>
          </>
        )}
        <Button
          variant="outline"
          className="mt-1.5 max-sm:w-full max-sm:max-w-[200px]"
          disabled={busy}
          disabledTone="busy"
          onClick={pick}
        >
          {t.importing.row.choose}
        </Button>
        {/* Label-bound file field: keyboard users never meet the drag path. `.json`
            only — CSV is export-only. */}
        <input
          ref={inputRef}
          type="file"
          accept=".json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => void handleFiles(Array.from(e.target.files ?? []))}
        />
      </div>

      {rejection && (
        // Not keyed, so a repeat refusal re-keys only the line and the height does not dip. The
        // line holds text alone, so its clip can stay on.
        <div
          className={`grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows] duration-220 ease-soft ${
            leaving ? 'grid-rows-[0fr]' : 'grid-rows-[1fr] starting:grid-rows-[0fr]'
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            {/* `warn`, never `neg`: picking the wrong file is not an error worth alarming
                about, and the portfolio is untouched. */}
            <div
              key={rejection.n}
              role="status"
              className={`mt-2 text-small text-warn duration-220 ${
                leaving
                  ? 'animate-out fill-mode-forwards fade-out'
                  : 'animate-in fade-in slide-in-from-top-1'
              }`}
            >
              {fileRejection(rejection.code, t)}
            </div>
          </div>
        </div>
      )}

      {session > 0 && attempt && (
        <ImportDialog
          key={session}
          attempt={attempt}
          open={open}
          onClose={() => setOpen(false)}
          onChooseAnother={() => {
            setOpen(false);
            pick();
          }}
        />
      )}
    </div>
  );
}

function middleTruncate(name: string, max = 34): string {
  if (name.length <= max) return name;
  const head = Math.ceil((max - 1) / 2);
  return `${name.slice(0, head)}…${name.slice(-(max - 1 - head))}`;
}
