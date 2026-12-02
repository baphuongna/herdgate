import { DialogSurface, type DialogProps } from "./Dialog.tsx";

export type SheetProps = DialogProps;

/** The bottom-docked Dialog variant for frames up to 560 px. */
export function Sheet(props: SheetProps) {
  return <DialogSurface {...props} sheet />;
}
