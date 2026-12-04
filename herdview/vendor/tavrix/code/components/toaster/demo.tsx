/* Adapted from Affect UI, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId } from "react";
import { Toaster, toast } from "./index";
import "./demo.css";

const icons = {
  document: "M7 3.5h7l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5zM14 3.5V8h4.5M8.5 12.5h7M8.5 16h5",
  save: "M6 4h9.5L20 8.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 4v4.5h7V4M8 20v-6h8v6",
  delete: "M4.5 7h15M10 11v5.5M14 11v5.5M6 7l.8 11.2A2 2 0 0 0 8.8 20h6.4a2 2 0 0 0 2-1.8L18 7M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2",
  upload: "M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15",
  sync: "M19.5 12a7.5 7.5 0 0 1-13.3 4.8M4.5 12a7.5 7.5 0 0 1 13.3-4.8M18 3.5v4h-4M6 20.5v-4h4",
};
function Icon({ name }: { name: keyof typeof icons }) { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[name]} /></svg>; }

export function ToasterDemo() {
  const id = useId();
  useEffect(() => {
    const initial = `${id}-initial`;
    toast.success("Draft saved", { id: initial, toaster: id, description: "Q3 Board Report · all changes kept" });
    return () => toast.dismiss(initial);
  }, [id]);
  const save = () => toast.success("Draft saved", { toaster: id, description: "Q3 Board Report · all changes kept" });
  const remove = () => toast("File moved to trash", { toaster: id, description: "Budget-2027.xlsx", action: { label: "Undo", onClick: () => { toast.success("File restored", { toaster: id }); } } });
  const upload = () => { void toast.promise(new Promise<void>((resolve) => setTimeout(resolve, 1800)), { loading: { title: "Uploading report", description: "Q3 Board Report.pdf" }, success: { title: "Upload complete", description: "Q3 Board Report.pdf" }, error: "Upload failed" }, { toaster: id }); };
  const sync = () => toast.error("Sync failed", { toaster: id, description: "Try again in a moment" });
  return <div className="toaster-demo"><div className="toaster-demo__col"><div className="toaster-demo__card"><div className="toaster-demo__head"><span className="toaster-demo__doc"><Icon name="document" /></span><div><b>Q3 Board Report</b><span>Finance · edited 2 min ago</span></div></div><div className="toaster-demo__grid"><button type="button" onClick={save}><Icon name="save" />Save draft</button><button type="button" onClick={remove}><Icon name="delete" />Delete file</button><button type="button" onClick={upload}><Icon name="upload" />Upload report</button><button type="button" onClick={sync}><Icon name="sync" />Sync</button></div></div><p>Press <kbd>F8</kbd> to jump to notifications</p><div className="toaster-demo__slot"><Toaster id={id} inline position="top-center" offset={0} /></div></div></div>;
}
