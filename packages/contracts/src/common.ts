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

/** Every non-2xx response from apps/api has this shape. */
export const ApiError = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;
