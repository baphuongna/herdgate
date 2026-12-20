/* Local preview for OTP Input – rebuilt from the upstream Clean preview DOM. */
"use client";

import { useState } from "react";
import { OtpInput, type OtpStatus } from "./index";
import "./demo.css";

export function OtpInputDemo() {
  const [code, setCode] = useState("482913");
  const [status, setStatus] = useState<OtpStatus>("success");

  const change = (next: string) => {
    setCode(next);
    if (status !== "idle") setStatus("idle");
  };

  return (
    <div className="otp-demo">
      <div className="otp-democ">
        <div className="otp-democ__body">
          <span className="otp-democ__icon" aria-hidden="true">
            <svg viewBox="0 0 16 16"><rect x="1.75" y="3.25" width="12.5" height="9.5" rx="2" /><path d="M2.5 4.75l5.5 4 5.5-4" /></svg>
          </span>
          <h3 className="otp-democ__title">Check your email</h3>
          <p className="otp-democ__text">We sent a code to <strong>maya@acme.com</strong></p>
          <OtpInput
            className="otp-demo__otp"
            length={6}
            separator={3}
            align="center"
            value={code}
            status={status}
            errorMessage="That code didn't work. 2 tries left."
            onChange={change}
            onComplete={(value) => setStatus(value === "482913" ? "success" : "error")}
            onResend={() => setCode("")}
            resendIn={23}
          />
        </div>
        <p className="otp-democ__hint">Demo code: <span>482&nbsp;913</span></p>
      </div>
    </div>
  );
}

export default OtpInputDemo;
