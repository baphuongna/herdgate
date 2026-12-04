/* Adapted from Affect UI's Text Field preview, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState } from "react";
import { TextField } from "./index";

export function TextFieldDemo() {
  const [email, setEmail] = useState("maya@acme");
  const invalidEmail = email.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  return (
    <div className="tf-demo">
      <form className="tf-democ" noValidate onSubmit={(event) => event.preventDefault()}>
        <TextField label="Workspace name" defaultValue="Maya Labs" maxLength={32} counter clearable />
        <TextField label="Workspace URL" defaultValue="maya-labs" prefix="acme.app/" hint="Lowercase letters, numbers and dashes." spellCheck={false} autoCapitalize="none" />
        <TextField label="Billing email" type="email" optional value={email} onChange={(event) => setEmail(event.target.value)} hint="Invoices go here." error={invalidEmail ? "Enter a full email, like maya@acme.com" : undefined} />
        <TextField label="Password" type="password" defaultValue="orbit-lantern-42" autoComplete="new-password" />
        <TextField label="API key" defaultValue="aui_demo_4f9a2c71e8b3" inputClassName="tf-democ__mono" readOnly copyable />
      </form>
    </div>
  );
}
