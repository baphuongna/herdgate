const required = new Set([1, 2, 4, 9, 12, 13, 14, 15]);
export function matrix(rows) {
  return Array.from({ length: 17 }, (_, i) => {
    const row = i + 1;
    return { row, ...(required.has(row) ? rows[row] ?? { status: "not-run" } : { status: "deferred", to: row === 17 ? "F3" : "F5" }) };
  });
}
export function passed(table, health, cleanup) {
  return health === true && cleanup === true && [...required].every(row => table.some(entry => entry.row === row && entry.status === "pass"));
}
export function gridMatches(dom, read, cols, rows, expectedCols, expectedRows) {
  // Herdr can omit unused padding at the right edge; leading/interior spaces and all blank rows matter.
  const unpad = row => row.replace(/ +$/, "");
  return cols > 0 && rows > 0 && cols === expectedCols && rows === expectedRows && dom.length === rows && read.length === rows
    && dom.every((row, i) => unpad(row.replaceAll("\u00a0", " ")) === unpad(read[i]));
}
export function watchVerdict(ack, keysError, inputError, receipt, id, pane) {
  const refused = f => f?.type === "error" && f.code === "read_only";
  return ack?.mode === "observe" && keysError !== inputError && refused(keysError) && refused(inputError)
    && receipt?.type === "input-result" && receipt.id === id && receipt.pane_id === pane && receipt.ok === false && receipt.code === "read_only";
}
