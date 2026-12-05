import { z } from "zod";

/** Amounts are integer pesewas (1 GHS = 100 pesewas). Never floats. */
export const Pesewas = z.number().int().nonnegative();
export type Pesewas = z.infer<typeof Pesewas>;

export const Money = z.object({
  amount: Pesewas,
  currency: z.literal("GHS"),
});
export type Money = z.infer<typeof Money>;

export const Id = z.uuid();
export type Id = z.infer<typeof Id>;

export const IsoDateTime = z.iso.datetime({ offset: true });
export type IsoDateTime = z.infer<typeof IsoDateTime>;

/** E.164 with a leading +, e.g. +233241234567. */
export const Phone = z
  .string()
  .regex(/^\+[1-9]\d{7,14}$/, "Use international format, e.g. +233241234567");
export type Phone = z.infer<typeof Phone>;

export const Code = z.string().regex(/^[a-z0-9_]+$/);

/** Cursor pagination for list endpoints. */
export const PageQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type PageQuery = z.infer<typeof PageQuery>;

export const page = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
  });

/** Every non-2xx response from apps/api has this shape. */
export const ApiError = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;
