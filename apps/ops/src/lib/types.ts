import type { RouteName, Routes } from "@wokka/contracts";
import type { z } from "zod";

type Field<N extends RouteName, K extends "params" | "query" | "body"> =
  Routes[N] extends Record<K, infer S extends z.ZodType> ? z.input<S> : never;

export type Input<N extends RouteName> = {
  params?: Field<N, "params">;
  query?: Field<N, "query">;
  body?: Field<N, "body">;
};
export type Output<N extends RouteName> = z.output<Routes[N]["response"]>;

/** The error the console shows: the API's code and its human message. */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}
