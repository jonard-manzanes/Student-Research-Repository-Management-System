import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** Native modal dialog supplies top-layer rendering, focus trapping and background inertness. */
export function VerificationModal({ title, icon, onClose, children }: {
  title: string; icon: ReactNode; onClose: () => void; children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog?.showModal();
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    dialogRef.current?.querySelector<HTMLButtonElement>('.public-modal-close')?.focus();
  }, [title]);
  return <dialog ref={dialogRef} className="public-verification-modal" role="dialog" aria-modal="true" aria-labelledby="verification-modal-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    }}>
    <header className="public-modal-header">{icon}<h2 id="verification-modal-title">{title}</h2>
      <button type="button" className="public-modal-close" aria-label="Close verification method" onClick={onClose}><X size={20} aria-hidden="true" /></button>
    </header>
    {children}
  </dialog>;
}
