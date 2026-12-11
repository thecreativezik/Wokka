"use client";
import type { RouteName } from "@wokka/contracts";
import { useEffect, useRef, useState } from "react";
import { call } from "./client";
import type { Input, Output } from "./types";

type Paged = { items: unknown[]; nextCursor: string | null };

/**
 * A server-filtered list: refetches when the query changes (search debounced), and appends the
 * next page on demand. The first page comes from the server render.
 */
export function useList<N extends RouteName>(
  name: N,
  query: NonNullable<Input<N>["query"]>,
  initial: Output<N>,
) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const first = useRef(true);
  const key = JSON.stringify(query);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the serialised query is the dependency
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => {
      setLoading(true);
      call(name, { query } as Input<N>)
        .then(setData)
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(id);
  }, [key]);

  const more = async () => {
    const cursor = (data as Paged).nextCursor;
    if (!cursor) return;
    setLoading(true);
    try {
      const next = (await call(name, { query: { ...query, cursor } } as Input<N>)) as Paged;
      setData(
        (d) =>
          ({
            ...(d as object),
            ...next,
            items: [...(d as Paged).items, ...next.items],
          }) as Output<N>,
      );
    } finally {
      setLoading(false);
    }
  };
  return { data, loading, more };
}
