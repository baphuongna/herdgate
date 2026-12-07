/** Exactly one mode must be requested. The operator validates the bounded lifetime itself. */
export function readOperatorExpiry(env: NodeJS.ProcessEnv): number | null {
  const resident = env.HERDVIEW_OPERATOR_RESIDENT === "1";
  const deadline = env.HERDVIEW_OPERATOR_EXPIRES_AT;
  if (resident && deadline !== undefined) {
    throw new Error("HERDVIEW_OPERATOR_RESIDENT=1 and HERDVIEW_OPERATOR_EXPIRES_AT are mutually exclusive");
  }
  if (resident) return null;
  if (!deadline) throw new Error("Set HERDVIEW_OPERATOR_RESIDENT=1 or HERDVIEW_OPERATOR_EXPIRES_AT");
  return Date.parse(deadline);
}
