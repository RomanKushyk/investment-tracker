import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '../../components/ui/Button';
import { fieldVariants } from '../../components/ui/field-variants';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
  DialogActions,
  DialogBody,
  DialogFooter,
  DialogHeader,
} from '../../components/ui/Dialog';
import { toastWriteFailure, useClearAll } from '../../hooks/queries';
import { useDraft } from '../../state/draft';
import { useBackupDownload } from '../../hooks/useBackupDownload';
import { useT } from '../../i18n/useT';

// The erase body's middle sentence documents the erase SCOPE: the quote draft
// goes with the data, the settings key is retained. The one piece that must NOT
// be translated is passed as DATA — `typeToConfirm(CONFIRM_WORD)` keeps the literal
// the confirm compares against, so no translation can make the button unarmable.
const CONFIRM_WORD = 'erase';

// The one trigger, opening the typed-word AlertDialog below. A fresh session key
// per open resets the typed and backed-up state while the closed dialog stays
// mounted through its exit.
export function DangerZone() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  return (
    <>
      <Button
        variant="outlineDanger"
        onClick={() => {
          setSession((s) => s + 1);
          setOpen(true);
        }}
      >
        {t.danger.trigger}
      </Button>
      {session > 0 && <ClearDataDialog key={session} open={open} onClose={() => setOpen(false)} />}
    </>
  );
}

function ClearDataDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const clearAll = useClearAll();
  const backup = useBackupDownload();
  const [typed, setTyped] = useState('');
  const [backedUp, setBackedUp] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  // Progressive arming: the destructive button stays disabled until the typed word
  // matches, case-insensitive and trimmed.
  const armed = typed.trim().toLowerCase() === CONFIRM_WORD;

  function confirm() {
    clearAll.mutate(undefined, {
      onSuccess: () => {
        // The quote draft references erased asset ids, so it is reset with the data.
        useDraft.getState().setDate('');
        toast.success(t.danger.success);
        onClose();
      },
      // Atomic clearAll: a failure commits nothing and the dialog stays open.
      onError: (error) => toastWriteFailure(error, t.danger.failed),
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      onOpenAutoFocus={(e) => {
        e.preventDefault(); // Radix would focus the Cancel button
        inputRef.current?.focus();
      }}
    >
      <DialogHeader>
        <AlertDialogTitle asChild>
          <h3 className="m-0 text-h3">{t.danger.title}</h3>
        </AlertDialogTitle>
      </DialogHeader>
      <DialogBody>
        <AlertDialogDescription asChild>
          <p className="m-0 mb-3.5 text-body text-muted">{t.danger.body}</p>
        </AlertDialogDescription>
        <label htmlFor={inputId} className="mb-1 block text-small text-muted">
          {t.danger.typeToConfirm(CONFIRM_WORD)}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          className={fieldVariants({ className: 'w-full px-3 text-body' })}
        />
        <Button
          variant="outline"
          className="mt-3 w-full"
          disabled={backup.pending || backedUp}
          // Busy while the copy downloads; gated once it is done.
          disabledTone={backup.pending ? 'busy' : 'gated'}
          onClick={() => {
            void backup.download().then((ok) => ok && setBackedUp(true));
          }}
        >
          <span key={String(backedUp)} className="animate-in duration-220 fade-in">
            {backedUp ? t.danger.backupDone : t.danger.backupFirst}
          </span>
        </Button>
      </DialogBody>
      <DialogFooter>
        <DialogActions
          cancel={
            <AlertDialogCancel asChild>
              <Button variant="ghost">{t.assets.cancel}</Button>
            </AlertDialogCancel>
          }
        >
          <Button
            variant="danger"
            disabled={!armed || clearAll.isPending}
            // Busy while the erase runs; gated until `erase` is typed.
            disabledTone={clearAll.isPending ? 'busy' : 'gated'}
            onClick={confirm}
          >
            {t.danger.action}
          </Button>
        </DialogActions>
      </DialogFooter>
    </AlertDialog>
  );
}
