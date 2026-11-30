import assert from "node:assert/strict";
import { test } from "node:test";
import { confluenceImports } from "../scripts/catalog-vite.ts";

test("usage badges track runtime imports, not comments, strings, or type-only imports", () => {
  assert.deepEqual(confluenceImports("Example.tsx", `
    // import { TreeView } from '@confluence/components/tree-view/index';
    const example = "import '@confluence/components/tooltip/index.css'";
    import { type BadgeTone } from '@confluence/components/badge/index';
    import type { ReactNode } from 'react';
    import '@confluence/components/button/index.css';
    import { Button, type ButtonProps } from '@confluence/components/button/index';
    export { NumberTicker } from '@confluence/motion/number-ticker';
    const café = () => import('@confluence/components/tree-view/index');
    export const UI = () => <Button />;
  `), ["components/button", "components/tree-view", "motion/number-ticker"]);
});
