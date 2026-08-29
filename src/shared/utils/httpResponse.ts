import type { Response } from 'express';

/** Envelope shape shared by every successful API response — see docs/api.md. */
export function sendData<T>(res: Response, statusCode: number, data: T): void {
  res.status(statusCode).json({ data });
}

export function sendNoContent(res: Response): void {
  res.status(204).send();
}
