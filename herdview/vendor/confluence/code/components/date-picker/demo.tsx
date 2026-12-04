/* Adapted from Affect UI (components/date-picker-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { DatePicker } from "./index";
import "./demo.css";

const weekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/** The preview from the upstream page: a run's first weekday and an optional stop date. */
export function DatePickerDemo() {
  const [firstRun, setFirstRun] = useState(new Date(2026, 11, 1));

  return (
    <div className="dpk-demo">
      <form className="dpk-democ">
        <DatePicker
          label="First run"
          value={firstRun}
          onChange={setFirstRun}
          min={new Date()}
          isDateDisabled={weekend}
          hint="Research Agent only runs on weekdays."
        />
        <DatePicker
          label="Stop after"
          min={firstRun}
          optional
          placeholder="Keeps running"
        />
      </form>
    </div>
  );
}

export default DatePickerDemo;
