// The one place that writes to the console. Everything else calls log().
export function log(level, message, fields = {}) {
  const line = JSON.stringify({ level, message, ...fields });
  if (process.env.LEDGER_QUIET) return line;
  if (level === 'error') console.error(line);
  else console.log(line);
  return line;
}
