/**
 * Validation gates shared by the v2 Chrome performance lanes (self-contained per D28; same contract as
 * the lane v1 had, herdview/test/perf/gates.mjs, gone with v1).
 *
 * A perf number that cannot fail is not a measurement. Each lane writes its raw JSON and report first,
 * then runs its integrity checks and exits GATE_EXIT (3) if any check fails.
 */

export class GateFailure extends Error {
  constructor(lane, failures) {
    super(`${lane}: ${failures.length} validation gates failed\n  - ${failures.join("\n  - ")}`);
    this.name = "GateFailure";
    this.lane = lane;
    this.failures = failures;
  }
}

export function gate(lane, checks) {
  const failures = [];
  for (const check of checks) {
    let result;
    try {
      result = check.check();
    } catch (error) {
      failures.push(`${check.name}: check threw — ${error.message}`);
      continue;
    }
    if (!result || result.ok !== true) {
      failures.push(`${check.name}: ${result?.why ?? "not met"}`);
    }
  }
  if (failures.length) throw new GateFailure(lane, failures);
  return true;
}

export const GATE_EXIT = 3;

export function finish(lane, writeReports, checks, log = console.log) {
  writeReports();
  try {
    gate(lane, checks);
    log(`${lane}: validation gates passed (${checks.length} checks)`);
    return 0;
  } catch (error) {
    if (error instanceof GateFailure) {
      console.error(error.message);
      log(`raw written; exit ${GATE_EXIT} — this run is not usable as a measurement`);
      return GATE_EXIT;
    }
    throw error;
  }
}
