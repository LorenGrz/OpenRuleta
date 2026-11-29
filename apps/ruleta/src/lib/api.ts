import type {
  EmailMessage,
  ParticipantInput,
  Prize,
  PrizeInput,
  PrizePatch,
  WinnerParticipant,
} from "@openruleta/core";

import type { PrizeCatalogErrorCode } from "./prizeCatalog.ts";

export type Participant = WinnerParticipant;
export type { Prize, PrizeCatalogErrorCode, PrizeInput, PrizePatch };

export type ParticipantsResponse = {
  participants: Participant[];
  count: number;
};

export async function fetchParticipants(
  signal?: AbortSignal,
): Promise<ParticipantsResponse> {
  const res = await fetch("/api/participants", { cache: "no-store", signal });
  if (!res.ok) throw new Error(`GET /api/participants -> ${res.status}`);
  return (await res.json()) as ParticipantsResponse;
}

export type ImportResult = {
  inserted: number;
  duplicates: number;
  /** Rows the server rejected on revalidation. */
  invalid: number;
};

/** Bulk-adds participants (CSV import). Throws with the server's message when it sent one. */
export async function importParticipants(
  rows: ParticipantInput[],
): Promise<ImportResult> {
  const res = await fetch("/api/participants", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rows }),
  });
  if (!res.ok) {
    let message = `POST /api/participants -> ${res.status}`;
    try {
      const body = (await res.json()) as { error?: unknown };
      if (typeof body.error === "string") message = body.error;
    } catch {
      // keep the status message
    }
    throw new Error(message);
  }
  return (await res.json()) as ImportResult;
}

export async function deleteParticipant(id: string): Promise<void> {
  const res = await fetch("/api/participants", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  if (!res.ok) throw new Error(`DELETE /api/participants -> ${res.status}`);
}

export async function deleteAllParticipants(): Promise<void> {
  const res = await fetch("/api/participants", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ all: true }),
  });
  if (!res.ok)
    throw new Error(`DELETE /api/participants (all) -> ${res.status}`);
}

/** Resolves with the confirmed winner as stored (wonAt / prize set). */
export async function confirmWinner(
  id: string,
  prize?: string | null,
): Promise<Participant> {
  const res = await fetch("/api/winners", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, prize: prize ?? "" }),
  });
  if (!res.ok) throw new Error(`POST /api/winners -> ${res.status}`);
  return ((await res.json()) as { participant: Participant }).participant;
}

export async function setWinnerPrize(id: string, prize: string): Promise<void> {
  const res = await fetch("/api/winners", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, prize }),
  });
  if (!res.ok) throw new Error(`PATCH /api/winners -> ${res.status}`);
}

export async function undoWinner(id: string): Promise<void> {
  const res = await fetch("/api/winners", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  if (!res.ok) throw new Error(`DELETE /api/winners -> ${res.status}`);
}

export async function resetWinners(): Promise<void> {
  const res = await fetch("/api/winners/reset", { method: "POST" });
  if (!res.ok) throw new Error(`POST /api/winners/reset -> ${res.status}`);
}

/** 200 body of POST /api/winners/notify (contract documented in the route). */
export type NotifyWinnerResponse = {
  preview: EmailMessage;
  messageId: string;
  /** true when nothing was delivered (no SMTP configured on the server). */
  simulated: boolean;
  notifiedAt: string;
};

export type NotifyErrorCode =
  | "missing_id"
  | "invalid_id"
  | "not_found"
  | "not_a_winner"
  | "no_prize"
  | "send_failed";

/**
 * Normalized failure of the notify call. `message` is the server's
 * user-facing copy when it sent one (`serverMessage`), so the UI can show it
 * as-is; `code` is absent for network errors / non-JSON bodies.
 */
export class NotifyWinnerError extends Error {
  readonly status: number | null;
  readonly code: NotifyErrorCode | null;
  readonly serverMessage: string | null;

  constructor(
    status: number | null,
    code: NotifyErrorCode | null,
    serverMessage: string | null,
  ) {
    super(
      serverMessage ?? `POST /api/winners/notify -> ${status ?? "network"}`,
    );
    this.name = "NotifyWinnerError";
    this.status = status;
    this.code = code;
    this.serverMessage = serverMessage;
  }
}

/** Sends the winner email (real over SMTP, else simulated) and stamps notifiedAt. Resend-safe. */
export async function notifyWinner(id: string): Promise<NotifyWinnerResponse> {
  let res: Response;
  try {
    res = await fetch("/api/winners/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  } catch {
    throw new NotifyWinnerError(null, null, null);
  }
  if (!res.ok) {
    let body: { error?: unknown; code?: unknown } = {};
    try {
      body = (await res.json()) as typeof body;
    } catch {
      body = {};
    }
    throw new NotifyWinnerError(
      res.status,
      typeof body.code === "string" ? (body.code as NotifyErrorCode) : null,
      typeof body.error === "string" ? body.error : null,
    );
  }
  return (await res.json()) as NotifyWinnerResponse;
}

// ── Prize catalog (/api/prizes, /api/winners/batch) ────────────────────────

/**
 * Failure of a prize-catalog call. `message` is the server's user-facing copy
 * when it sent one (`serverMessage`), so the UI can show it as-is (e.g. the
 * 409 of deleting a prize with winners); `code` is absent for network errors
 * and non-JSON bodies.
 */
export class PrizeCatalogApiError extends Error {
  readonly status: number | null;
  readonly code: PrizeCatalogErrorCode | null;
  readonly serverMessage: string | null;

  constructor(
    request: string,
    status: number | null,
    code: PrizeCatalogErrorCode | null,
    serverMessage: string | null,
  ) {
    super(serverMessage ?? `${request} -> ${status ?? "network"}`);
    this.name = "PrizeCatalogApiError";
    this.status = status;
    this.code = code;
    this.serverMessage = serverMessage;
  }
}

async function catalogRequest<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const label = `${method} ${url}`;
  const init: RequestInit = { method, cache: "no-store", signal };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new PrizeCatalogApiError(label, null, null, null);
  }
  if (!res.ok) {
    let data: { error?: unknown; code?: unknown } = {};
    try {
      data = (await res.json()) as typeof data;
    } catch {
      data = {};
    }
    throw new PrizeCatalogApiError(
      label,
      res.status,
      typeof data.code === "string"
        ? (data.code as PrizeCatalogErrorCode)
        : null,
      typeof data.error === "string" ? data.error : null,
    );
  }
  return (await res.json()) as T;
}

/** Logo URLs offered by the catalog's logo picker (`public/logos/`). */
export async function fetchLogos(signal?: AbortSignal): Promise<string[]> {
  const data = await catalogRequest<{ logos: string[] }>(
    "GET",
    "/api/logos",
    undefined,
    signal,
  );
  return data.logos;
}

/** The whole catalog in display order, with `remaining` per prize. */
export async function fetchPrizes(signal?: AbortSignal): Promise<Prize[]> {
  const data = await catalogRequest<{ prizes: Prize[] }>(
    "GET",
    "/api/prizes",
    undefined,
    signal,
  );
  return data.prizes;
}

export async function createPrize(input: PrizeInput): Promise<Prize> {
  const data = await catalogRequest<{ prize: Prize }>(
    "POST",
    "/api/prizes",
    input,
  );
  return data.prize;
}

/** Rejects with 409 `quantity_below_delivered` when quantity < units given out. */
export async function updatePrize(
  id: string,
  patch: PrizePatch,
): Promise<Prize> {
  const data = await catalogRequest<{ prize: Prize }>("PATCH", "/api/prizes", {
    ...patch,
    id,
  });
  return data.prize;
}

/** Rejects with 409 `has_winners` when the prize already has winners. */
export async function deletePrize(id: string): Promise<void> {
  await catalogRequest<{ ok: true }>("DELETE", "/api/prizes", { id });
}

/**
 * Confirms a draw of one prize, all or nothing. Resolves with the winners in
 * `participantIds` order. Rejects with a PrizeCatalogApiError: 409
 * `out_of_stock` / `already_won`, 404 `not_found` / `participant_not_found`.
 */
export async function assignPrizeBatch(
  prizeId: string,
  participantIds: string[],
): Promise<Participant[]> {
  const data = await catalogRequest<{ winners: Participant[] }>(
    "POST",
    "/api/winners/batch",
    { prizeId, participantIds },
  );
  return data.winners;
}
