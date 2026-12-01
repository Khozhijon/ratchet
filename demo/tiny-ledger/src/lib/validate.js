import { AppError } from './errors.js';

// validate(body, schema) checks a request body and returns it. A schema maps a field to
// 'string' | 'cents' | 'id' | 'string?' | 'cents?' | 'id?' | ['id'] (a list of ids).
export function validate(body, schema) {
  if (!body || typeof body !== 'object') throw new AppError(422, 'invalid_body', 'body must be a JSON object');
  for (const [field, type] of Object.entries(schema)) {
    const optional = typeof type === 'string' && type.endsWith('?');
    const t = optional ? type.slice(0, -1) : type;
    const v = body[field];
    if (v === undefined || v === null) {
      if (optional) continue;
      throw new AppError(422, 'missing_field', `${field} is required`);
    }
    if (Array.isArray(t)) {
      if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && x)) throw new AppError(422, 'invalid_field', `${field} must be a list of ids`);
    } else if (t === 'cents') {
      if (!Number.isSafeInteger(v) || v <= 0) throw new AppError(422, 'invalid_field', `${field} must be a positive whole number of cents`);
    } else if (typeof v !== 'string' || !v.trim()) {
      throw new AppError(422, 'invalid_field', `${field} must be a non-empty string`);
    }
  }
  return body;
}
