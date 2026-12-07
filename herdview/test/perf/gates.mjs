/**
 * Validation gates shared by the Chrome lanes.
 *
 * A perf number that cannot fail is not a measurement. Each lane therefore ends with a list of
 * assertions over the record it just wrote; a failed assertion throws AFTER the `raw.json` and the
 * report are on disk, so the evidence of the failure survives while the process exit status says
 * "this run proves nothing". Numbers stay in the file for the reader; the exit status is the verdict.
 */

/** Thrown by a lane whose measurement did not hold up; `failures` names every reason, not just the first. */
export class GateFailure extends Error {
  constructor(lane, failures) {
    super(`${lane}: ${failures.length} cổng xác thực thất bại\n  - ${failures.join("\n  - ")}`);
    this.name = "GateFailure";
    this.lane = lane;
    this.failures = failures;
  }
}

/**
 * Run every check and throw once with all of them. Checks are `{ ok, why }` functions so a lane can
 * report a broken measurement without stopping at the first one — a run that served the wrong build
 * and also dropped its samples is worth knowing about in full.
 */
export function gate(lane, checks) {
  const failures = [];
  for (const check of checks) {
    let result;
    try {
      result = check.check();
    } catch (error) {
      failures.push(`${check.name}: kiểm tra ném lỗi — ${error.message}`);
      continue;
    }
    if (!result || result.ok !== true) {
      failures.push(`${check.name}: ${result?.why ?? "không đạt"}`);
    }
  }
  if (failures.length) throw new GateFailure(lane, failures);
  return true;
}

/** Exit status used when a gate fails; distinct from an uncaught crash (`1`) and from `timeout` (`124`). */
export const GATE_EXIT = 3;

/** The §4 budget for the bridge's idle PSS, in MiB. */
export const PSS_BUDGET_MIB = 60;

/**
 * The PSS budget, applied to the unit it was written for.
 *
 * The row is "server's idle PSS ≤ 60 MiB", measured on the program that ships (O8-plan A2). The lane's
 * `source` unit runs the tree's TypeScript through Node's type stripping and is kept only so the two
 * numbers can be compared; scoring it against the shipped-runtime budget would be the C37 mistake again
 * — a rule attached to the wrong unit. So the verdict has three answers, not two:
 *
 *   `packaged` and a number      → ĐẠT / LỆCH, and this is a gate
 *   `source`                     → "không kết luận": no verdict, no score, the number stays in the file
 *   `packaged` and no number     → a gate failure: a packaged run that could not read PSS proves nothing
 *
 * Returned as data so the report and the gate say the same thing; the gate is just `verdict.ok`.
 */
export function pssBudget(record) {
  const unit = record?.profile?.unit ?? "source";
  const pss = record?.phases?.idlePss?.serverReading?.pssMiB ?? null;
  if (unit !== "packaged") {
    return { unit, pss, applies: false, ok: true, verdict: "không kết luận", why: `unit=${unit}: số PSS chỉ tham khảo, không áp ngân sách ≤ ${PSS_BUDGET_MIB} MiB` };
  }
  if (pss == null) {
    return { unit, pss, applies: true, ok: false, verdict: "không đo được", why: `unit=packaged nhưng không đọc được PSS của server (pid ${record?.phases?.idlePss?.serverPid ?? "?"})` };
  }
  return { unit, pss, applies: true, ok: pss <= PSS_BUDGET_MIB, verdict: pss <= PSS_BUDGET_MIB ? "ĐẠT" : `LỆCH +${Math.round((pss - PSS_BUDGET_MIB) * 10) / 10} MiB`,
    why: `unit=packaged PSS ${pss} MiB so với ngân sách ${PSS_BUDGET_MIB} MiB` };
}

/**
 * The CLI tail every lane shares: write the report, then gate, then exit. A gate failure prints the
 * reasons to stderr and exits `GATE_EXIT` — the raw file is already written, so the numbers behind the
 * failure are readable.
 */
export function finish(lane, writeReports, checks, log = console.log) {
  writeReports();
  try {
    gate(lane, checks);
    log(`${lane}: cổng xác thực đạt (${checks.length} kiểm tra)`);
    return 0;
  } catch (error) {
    if (error instanceof GateFailure) {
      console.error(error.message);
      log(`raw đã ghi; exit ${GATE_EXIT} — lần chạy này không dùng được làm số đo`);
      return GATE_EXIT;
    }
    throw error;
  }
}
