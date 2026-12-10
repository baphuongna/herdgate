/** A New… form may submit only to the host captured when it opened. */
export function createTargetAllowed(openedHost: string, currentHost: string, status: string, canAct: boolean): boolean {
  return openedHost === currentHost && status === "online" && canAct;
}
