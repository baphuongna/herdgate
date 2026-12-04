/* Adapted from Affect UI (motion/tilt-card demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { TiltCard } from "./index";
import "./demo.css";

/** Local preview: the membership card from the upstream page. */
export function TiltCardDemo() {
  return (
    <div className="tilt-card-demo">
      <TiltCard>
        <div className="tilt-card-demo__card">
          <div className="tilt-card-demo__top">
            <span className="tilt-card-demo__brand">affectUI <b>Pro</b></span>
            <svg className="tilt-card-demo__wave" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8.5 7.5a7 7 0 0 1 0 9M12 5a10.5 10.5 0 0 1 0 14M15.5 2.5a14 14 0 0 1 0 19" />
            </svg>
          </div>
          <span className="tilt-card-demo__chip" aria-hidden="true" />
          <div className="tilt-card-demo__number">•••• •••• •••• 4821</div>
          <div className="tilt-card-demo__bottom">
            <div>
              <span className="tilt-card-demo__label">Member</span>
              <span className="tilt-card-demo__value">Alex Morgan</span>
            </div>
            <div>
              <span className="tilt-card-demo__label">Since</span>
              <span className="tilt-card-demo__value">10/26</span>
            </div>
          </div>
        </div>
      </TiltCard>
      <p className="tilt-card-demo__caption">Move your pointer over the card</p>
    </div>
  );
}

export default TiltCardDemo;
