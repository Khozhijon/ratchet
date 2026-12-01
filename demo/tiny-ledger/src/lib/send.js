// send(status, body) is how every handler answers.
export const send = (status, body) => ({ status, body });
