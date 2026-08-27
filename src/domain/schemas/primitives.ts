import { z } from 'zod';

export const idSchema = z.string().trim().min(1);
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a date in YYYY-MM-DD format.');
export const isoDateTimeSchema = z.string().datetime({ offset: true });
export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected a time in HH:mm format.');
export const weekdaySchema = z.number().int().min(0).max(6);
export const nullableDateSchema = isoDateSchema.nullable();
export const nullableDateTimeSchema = isoDateTimeSchema.nullable();
