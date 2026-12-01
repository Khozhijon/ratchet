// The clock. Tests set it with setClock(); everything else calls now() for an ISO-8601 UTC string.
let clock = () => new Date();
export const setClock = (fn) => { clock = fn; };
export const now = () => clock().toISOString();
