export class AppError extends Error {
  constructor(status, message, details = undefined, code = undefined) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

export const notFound = (what = 'Record') => new AppError(404, `${what} not found`, undefined, 'NOT_FOUND');
export const forbidden = (msg = 'You do not have permission to perform this action') => new AppError(403, msg, undefined, 'FORBIDDEN');
export const badRequest = (msg, details) => new AppError(400, msg, details, 'BAD_REQUEST');
export const conflict = (msg, details) => new AppError(409, msg, details, 'CONFLICT');
export const unprocessable = (msg, details) => new AppError(422, msg, details, 'VALIDATION_ERROR');
