"use client";

import { useState } from "react";
import { SetupGuide } from "./index";

export default function SetupGuideDemo() {
  const [version, setVersion] = useState(0);
  return <SetupGuide key={version} onEdit={() => {}} onClose={() => setVersion((value) => value + 1)} />;
}
