"use client";

import { useCallback, useEffect, useState } from "react";

import {
  createPrize as createPrizeApi,
  deletePrize as deletePrizeApi,
  fetchPrizes,
  updatePrize as updatePrizeApi,
  type Prize,
  type PrizeInput,
  type PrizePatch,
} from "@/lib/api";

export type PrizeCatalog = {
  /** The catalog in display order; empty until loaded or when none exist. */
  prizes: Prize[];
  /** True when the last load failed (the previous list is kept). */
  loadFailed: boolean;
  /** Re-reads the catalog (e.g. after winners change `remaining`). */
  reload: () => Promise<Prize[]>;
  /** Each write reloads the catalog; rejects with a PrizeCatalogApiError. */
  create: (input: PrizeInput) => Promise<Prize>;
  update: (id: string, patch: PrizePatch) => Promise<Prize>;
  remove: (id: string) => Promise<void>;
};

/**
 * The raffle's prize catalog (database-backed, `/api/prizes`). Loaded once on
 * mount; callers reload it when they know `remaining` changed. Not the stand
 * prize wheel's `usePrizes` (localStorage).
 */
export function usePrizeCatalog(): PrizeCatalog {
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      const list = await fetchPrizes();
      setPrizes(list);
      setLoadFailed(false);
      return list;
    } catch (err) {
      setLoadFailed(true);
      throw err;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchPrizes(controller.signal)
      .then((list) => {
        setPrizes(list);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, []);

  // A failed reload after a successful write is not a failed write: the
  // write's result is returned either way and `loadFailed` reports the rest.
  const reloadQuietly = useCallback(
    () => reload().catch(() => undefined),
    [reload],
  );

  const create = useCallback(
    async (input: PrizeInput) => {
      const prize = await createPrizeApi(input);
      await reloadQuietly();
      return prize;
    },
    [reloadQuietly],
  );

  const update = useCallback(
    async (id: string, patch: PrizePatch) => {
      const prize = await updatePrizeApi(id, patch);
      await reloadQuietly();
      return prize;
    },
    [reloadQuietly],
  );

  const remove = useCallback(
    async (id: string) => {
      await deletePrizeApi(id);
      await reloadQuietly();
    },
    [reloadQuietly],
  );

  return { prizes, loadFailed, reload, create, update, remove };
}
