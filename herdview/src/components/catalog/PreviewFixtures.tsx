import { Badge } from "@confluence/components/badge/index";
import { Button } from "@confluence/components/button/index";
import { DropdownMenu } from "@confluence/components/dropdown-menu/index";
import { Switch } from "@confluence/components/switch/index";
import { useState } from "react";

// Herdview-owned fixtures pass real props to primitives without changing their vendored source.
export function ButtonExample() {
  return <Button>Example button</Button>;
}

export function BadgeExample() {
  return <Badge tone="success" dot>Ready</Badge>;
}

export function DropdownMenuExample() {
  const [choice, setChoice] = useState("None");
  return (
    <div className="grid justify-items-start gap-3">
      <DropdownMenu
        trigger={({ triggerProps }) => <Button {...triggerProps}>Choose a view</Button>}
        items={["Overview", "Activity"].map((label) => ({ label, onSelect: () => setChoice(label) }))}
      />
      <p role="status">Selected view: {choice}</p>
    </div>
  );
}

export function SwitchExample() {
  return <Switch label="Enable notifications" />;
}
