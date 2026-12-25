import { type ReactNode, useEffect, useId, useRef } from 'react'

/**
 * Dialog auf Basis von <dialog>: Escape, Fokusfalle und Hintergrundsperre kommen vom Browser.
 * `keepOpen`: Ein Tipp daneben schließt nicht, damit keine Eingaben verloren gehen.
 */
export function Sheet({ title, onClose, keepOpen, children }: { title: string; onClose: () => void; keepOpen?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref} className="sheet" aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (!keepOpen && e.target === ref.current) onClose() }}
    >
      <div className="stack">
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  )
}
