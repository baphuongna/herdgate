"use client";
/* Local preview rebuilt from the upstream Clean preview: the component with its sample integrations and a back button. */

import { IntegrationPicker } from "./index";
import "./demo.css";

export function IntegrationPickerDemo() {
  return (
    <div className="picker-demo">
      <IntegrationPicker onBack={() => {}} />
    </div>
  );
}

export default IntegrationPickerDemo;
