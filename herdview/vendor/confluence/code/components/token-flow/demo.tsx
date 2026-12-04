import { TokenFlow, type TokenLink } from ".";

const links: TokenLink[] = [
  { from: "system", to: "sonnet", tokens: 9000, cost: 0.054 },
  { from: "system", to: "gpt", tokens: 3000, cost: 0.015 },
  { from: "system", to: "flash", tokens: 2000, cost: 0.0012 },
  { from: "you", to: "sonnet", tokens: 4200, cost: 0.0252 },
  { from: "you", to: "gpt", tokens: 1200, cost: 0.006 },
  { from: "you", to: "flash", tokens: 600, cost: 0.00036 },
  { from: "turns", to: "sonnet", tokens: 11900, cost: 0.0714 },
  { from: "turns", to: "flash", tokens: 3000, cost: 0.0018 },
  { from: "tools", to: "sonnet", tokens: 101000, cost: 0.606 },
  { from: "tools", to: "gpt", tokens: 46000, cost: 0.23 },
  { from: "tools", to: "flash", tokens: 32000, cost: 0.0192 },
  { from: "files", to: "sonnet", tokens: 62000, cost: 0.372 },
  { from: "files", to: "flash", tokens: 34000, cost: 0.0204 },
  { from: "memory", to: "sonnet", tokens: 14000, cost: 0.084 },
  { from: "memory", to: "gpt", tokens: 8000, cost: 0.04 },
  { from: "sonnet", to: "done", tokens: 142000, cost: 0.852 },
  { from: "sonnet", to: "retry", tokens: 33200, cost: 0.1992 },
  { from: "sonnet", to: "cancel", tokens: 11800, cost: 0.0708 },
  { from: "gpt", to: "done", tokens: 28000, cost: 0.14 },
  { from: "gpt", to: "retry", tokens: 18000, cost: 0.09 },
  { from: "gpt", to: "cancel", tokens: 7700, cost: 0.0385 },
  { from: "flash", to: "done", tokens: 60000, cost: 0.036 },
  { from: "flash", to: "retry", tokens: 6000, cost: 0.0036 },
  { from: "flash", to: "cancel", tokens: 8500, cost: 0.0051 },
];

export default function TokenFlowDemo() {
  return <TokenFlow title="Answer a refund question" links={links} previous={{ tokens: 381000, cost: 1.82 }} streaming />;
}
