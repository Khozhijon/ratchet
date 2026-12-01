// Every error a handler throws is an AppError: an HTTP status, a stable code and a message.
export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const notFound = (what) => new AppError(404, 'not_found', `${what} not found`);
