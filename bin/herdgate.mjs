#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { main } from '../src/cli/main.mjs';

try {
  process.exitCode = (await main(process.argv.slice(2), fileURLToPath(import.meta.url))) ?? 0;
} catch (error) {
  console.error(`herdgate: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
