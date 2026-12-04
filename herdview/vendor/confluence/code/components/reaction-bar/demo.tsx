/* Demo of Affect UI's Reaction Bar preview: a post with like, comment, repost and share counts. */
"use client";

import { ReactionBar } from "./index";

export function ReactionBarDemo() {
  return <ReactionBar reactions={{ like: { count: 128 }, comment: { count: 24 }, repost: { count: 9 } }} />;
}

export default ReactionBarDemo;
