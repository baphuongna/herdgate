"use client";

import { useSyncExternalStore } from "react";
import { TimePicker } from ".";
import "./demo.css";

const subscribe = () => () => {};
const getTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export default function TimePickerDemo() {
  const timeZone = useSyncExternalStore(subscribe, getTimeZone, () => "");

  return (
    <div className="time-picker-demo">
      <form className="time-picker-demo__form" onSubmit={(event) => event.preventDefault()}>
        <TimePicker
          label="Run at"
          defaultValue="09:30"
          hint={`Every weekday, in your time zone${timeZone ? ` (${timeZone})` : ""}.`}
        />
        <TimePicker
          label="Don't start after"
          optional
          placeholder="Any time"
          hint="A run that would start later waits for the next day."
        />
      </form>
    </div>
  );
}
