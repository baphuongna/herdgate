/* Adapted from Affect UI's Spinner preview, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useState } from "react";
import { Spinner } from "./index";

const checks = [["Type check", "12s"], ["Lint", "8s"], ["Unit tests", "41s"], ["Eval suite", "1m 04s"]] as const;

export function SpinnerDemo() {
  const [done, setDone] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDone(done === checks.length ? 0 : done + 1), done === checks.length ? 3000 : 1100);
    return () => window.clearTimeout(timer);
  }, [done]);

  return (
    <div className="spd-demo">
      <section className="spd-democ" aria-label="Checks">
        <header className="spd-democ__head">
          <span className="spd-democ__title"><b>Checks</b><span>{done}/4</span></span>
          <button type="button" className="spd-btn" aria-disabled={done < checks.length || undefined} onClick={() => { if (done === checks.length) setDone(0); }}>
            <span className="spd-btn__icon">{done < checks.length ? <Spinner /> : <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.55M13 3v2.5h-2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span>
            {done < checks.length ? "Running" : "Re-run"}
          </button>
        </header>
        <ul className="spd-list">
          {checks.map(([name, took], index) => <li className="spd-row" data-done={index < done || undefined} key={name}>
            <span className="spd-row__icon">{index < done ? <svg className="spd-tick" viewBox="0 0 16 16" width="14" height="14" aria-label="Passed" role="img"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : <Spinner label={`${name} running`} />}</span>
            <span className="spd-row__name">{name}</span><span className="spd-row__took">{index < done ? took : ""}</span>
          </li>)}
        </ul>
      </section>
      <div className="spd-sizes">{[12, 14, 16, 20].map(size => <span className="spd-size" key={size}><span className="spd-size__box"><Spinner size={size} /></span><small>{size}</small></span>)}</div>
    </div>
  );
}
