/* Preview based on Affect UI's Separator Clean example. */
import { Separator } from "./index";
import "./demo.css";

export default function SeparatorDemo() {
  return (
    <div className="sep-demo">
      <section className="sep-demo__card" aria-label="Run history">
        <div className="sep-demo__head">
          <span className="sep-demo__title">Run history</span>
          <span className="sep-demo__stats">
            <span>12 runs</span><Separator orientation="vertical" />
            <span>1 failed</span><Separator orientation="vertical" />
            <span>41 min</span>
          </span>
        </div>
        <Separator />
        <div className="sep-demo__group">
          <Separator label="Today" decorative={false} />
          <ul className="sep-demo__list">
            <li className="sep-demo__row"><span className="sep-demo__name">Sync invoices to billing-api</span><span className="sep-demo__meta">14:02 · 3m 12s</span></li>
            <li className="sep-demo__row"><span className="sep-demo__name">Draft replies for 14 tickets</span><span className="sep-demo__meta">11:40 · 58s</span></li>
          </ul>
        </div>
        <div className="sep-demo__group">
          <Separator label="Earlier" decorative={false} />
          <ul className="sep-demo__list">
            <li className="sep-demo__row"><span className="sep-demo__name">Weekly usage report</span><span className="sep-demo__meta">Mon · 4m 05s</span></li>
            <li className="sep-demo__row"><span className="sep-demo__name">Migrate webhooks to v2</span><span className="sep-demo__meta">Sun · failed</span></li>
          </ul>
        </div>
      </section>
    </div>
  );
}
