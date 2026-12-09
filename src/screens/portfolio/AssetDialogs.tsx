import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { AssetForm } from '../../components/forms/AssetForm';
import { Button } from '../../components/ui/Button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
  DialogActions,
  DialogBody,
  DialogFooter,
  DialogHeader,
  Dialog,
} from '../../components/ui/Dialog';
import type { Asset } from '@quirenote/core/types';
import { toastWriteFailure, useDeleteAsset, useView } from '../../hooks/queries';
import { selectDeleteCounts } from '../../hooks/slices';
import { useBackupDownload } from '../../hooks/useBackupDownload';
import { useT } from '../../i18n/useT';
import type { AssetDialogsControl } from './useAssetDialogs';

// Destructive confirm with cascade counts and a backup CTA, but WITHOUT the
// typed-name arming: that stays reserved for the whole-portfolio erase.
function DeleteAssetDialog({
  asset,
  open,
  onClose,
}: {
  asset: Asset;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const deleteCounts = useView(selectDeleteCounts);
  const deleteAsset = useDeleteAsset();
  const backup = useBackupDownload();
  const [backedUp, setBackedUp] = useState(false);

  // FROZEN AT OPEN, not read live. `useDeleteAsset` invalidates the view on
  // success and this node stays MOUNTED for its exit, so a live read
  // repainted the sentence to zero counts while the dialog was still fading —
  // turning the last thing the user sees into a lie about what was deleted.
  const [counts] = useState(() => deleteCounts[asset.id]);

  // Where focus goes once the delete lands: the neighbours' ids, next first. They are read at
  // confirm, not from whether the opener is gone, because the deleted row can still be on screen
  // while the view re-reads (APG, Dialog: another element that provides logical work flow).
  const neighbours = useRef<string[] | null>(null);

  function confirm() {
    const drawn = [...document.querySelectorAll('[data-asset-edit]')].map((el) =>
      el.getAttribute('data-asset-edit'),
    );
    const at = drawn.indexOf(asset.id);
    const around = at < 0 ? [] : [drawn[at + 1], drawn[at - 1]];
    deleteAsset.mutate(asset.id, {
      onSuccess: () => {
        neighbours.current = around.filter((id) => id !== undefined && id !== null);
        toast.success(t.assets.deletedToast);
        onClose();
      },
      onError: (error) => toastWriteFailure(error, t.assets.deleteFailed),
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      onCloseAutoFocus={(event) => {
        if (neighbours.current === null) return;
        event.preventDefault();
        const edits = [...document.querySelectorAll<HTMLElement>('[data-asset-edit]')];
        const next = neighbours.current
          .map((id) => edits.find((el) => el.getAttribute('data-asset-edit') === id))
          .find((el) => el !== undefined);
        (next ?? document.querySelector<HTMLElement>('[data-asset-add]'))?.focus();
      }}
    >
      <DialogHeader>
        <AlertDialogTitle asChild>
          <h3 className="m-0 text-h3">{t.assets.deleteTitle(asset.name)}</h3>
        </AlertDialogTitle>
      </DialogHeader>
      <DialogBody>
        <AlertDialogDescription asChild>
          <p className="m-0 mb-3.5 text-body text-muted">
            {t.assets.deleteBody(counts.transactions, counts.quoteDays)}
          </p>
        </AlertDialogDescription>
        <Button
          variant="outline"
          className="w-full"
          disabled={backup.pending || backedUp}
          disabledTone={backup.pending ? 'busy' : 'gated'}
          onClick={() => {
            void backup.download().then((ok) => ok && setBackedUp(true));
          }}
        >
          {backedUp ? t.danger.backupDone : t.danger.backupFirst}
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
            disabled={deleteAsset.isPending}
            disabledTone="busy"
            onClick={confirm}
          >
            {t.assets.deleteAction}
          </Button>
        </DialogActions>
      </DialogFooter>
    </AlertDialog>
  );
}

/**
 * The three asset dialogs, rendered ONCE by whoever owns the control. They are
 * portalled, so where this sits in the tree does not matter — but keeping it out
 * of a table row is what stops four rows mounting four copies.
 */
export function AssetDialogs({ ctl }: { ctl: AssetDialogsControl }) {
  const { dialog, shown, session, close } = ctl;
  return (
    <>
      {(shown?.kind === 'create' || shown?.kind === 'edit') && (
        <Dialog
          open={dialog?.kind === 'create' || dialog?.kind === 'edit'}
          onOpenChange={(open) => !open && close()}
          width={520}
        >
          <AssetForm
            key={session}
            mode={shown.kind}
            asset={shown.kind === 'edit' ? shown.asset : undefined}
            existingAssetCount={ctl.assetCount}
            pending={ctl.pending}
            onCancel={close}
            onSubmit={(values) =>
              shown.kind === 'edit' ? ctl.submitEdit(shown.asset, values) : ctl.submitCreate(values)
            }
          />
        </Dialog>
      )}

      {shown?.kind === 'delete' && (
        <DeleteAssetDialog
          key={session}
          asset={shown.asset}
          open={dialog?.kind === 'delete'}
          onClose={close}
        />
      )}
    </>
  );
}
