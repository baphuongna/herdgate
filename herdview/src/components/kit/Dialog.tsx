/*
 * Kit recipe 6 — Dialog: the one modal with the §5.4/§7.3 ladder — 400 (confirm), 560 (form),
 * 900 (settings); header 44 with the titled ✕, body padded 16, footer 52 with the secondary
 * action left and the primary right. Free base: `dialog` (a native <dialog>: focus lands on the
 * first interactive element, Escape/backdrop close it and the focus returns to the opener).
 * `testId` lands on the `<dialog>` element itself, so checks stay stable.
 */
import type { ReactElement, ReactNode } from "react";
import { Dialog as FreeDialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { useT } from "@/lib/i18n";

/** The vendor dialog's trigger shape: it receives the click, haspopup and expanded state. */
type DialogTriggerProps = {
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
  "aria-haspopup"?: "dialog";
  "aria-expanded"?: boolean;
};

/** The §5.4 ladder in px. */
const WIDTH = { sm: 400, md: 560, lg: 900 } as const;

export type DialogSize = keyof typeof WIDTH;

export type DialogProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactElement<DialogTriggerProps>;
  title: ReactNode;
  description?: ReactNode;
  size?: DialogSize;
  children?: ReactNode;
  /** Footer, freely composed (rare) */
  footer?: ReactNode;
  /** The §7.3 footer: secondary actions left, primary right */
  footerSecondary?: ReactNode;
  footerPrimary?: ReactNode;
  closeOnBackdrop?: boolean;
  testId?: string;
  /** Extra classes for the shell's own dialog hooks (keyboard room, opaque surfaces) */
  className?: string;
};

export function Dialog(props: DialogProps) {
  return <DialogSurface {...props} />;
}

/** Internal shared implementation; public Dialog and Sheet accept the exact same props. */
export function DialogSurface({ open, onOpenChange, trigger, title, description, size = "md", children, footer, footerSecondary, footerPrimary, closeOnBackdrop, testId, className, sheet }: DialogProps & { sheet?: boolean }) {
  const { t } = useT();
  const composed = footerSecondary != null || footerPrimary != null
    ? (
      <>
        {footerSecondary != null && <span className="hv-dialog__side">{footerSecondary}</span>}
        {footerPrimary != null && <span className="hv-dialog__main">{footerPrimary}</span>}
      </>
    )
    : footer;
  return (
    <FreeDialog
      className={[sheet ? "hv-sheet" : "hv-dialog", className].filter(Boolean).join(" ")}
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      title={title}
      description={description}
      width={WIDTH[size]}
      footer={composed}
      closeLabel={t("kit.dialog.close")}
      closeOnBackdrop={closeOnBackdrop}
      {...(testId != null ? { "data-testid": testId } : {})}
    >
      {children}
    </FreeDialog>
  );
}
