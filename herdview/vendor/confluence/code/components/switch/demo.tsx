/* Adapted from Affect UI's Switch preview, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
import { Switch } from "./index";

export function SwitchDemo() {
  return (
    <div className="sw-demo">
      <div className="sw-democ">
        <div className="sw-democ__rows">
          <Switch placement="end" label="Daily digest" description="Approvals waiting, runs that finished or failed" defaultChecked />
          <Switch placement="end" label="Weekly usage report" description="Credits spent and the busiest agents, every Monday" />
          <Switch placement="end" label="Hold pushes at night" description="Mobile pushes wait until morning" defaultChecked />
          <Switch placement="end" label="Sound on new messages" description="Needs the desktop app" disabled />
        </div>
        <Switch size="sm" label="Compact rows" />
      </div>
    </div>
  );
}
