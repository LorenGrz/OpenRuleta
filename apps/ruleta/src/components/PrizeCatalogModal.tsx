/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useId, useRef, useState, type FormEvent } from "react";

import { siteConfig } from "@openruleta/config";

import { PrizeCatalogApiError, type Prize } from "@/lib/api";
import {
  MAX_CATALOG_LOGO_LENGTH,
  MAX_CATALOG_NAME_LENGTH,
  MAX_CATALOG_QUANTITY,
  MAX_CATALOG_SPONSOR_LENGTH,
  delivered,
  toCatalogDraft,
  validateCatalogDraft,
  type CatalogDraft,
  type CatalogDraftValidation,
  type CatalogFieldError,
} from "@/lib/prizeCatalog";

import type { PrizeCatalog } from "./usePrizeCatalog";
import { useDialog } from "./useDialog";

const m = siteConfig.ruleta.prizeCatalog.messages;

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint";

const INPUT =
  "w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-primary aria-[invalid=true]:border-error";

/** Above this many units the stock shows as a bar instead of one pip per unit. */
const MAX_PIPS = 24;

const fill = (s: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
    s,
  );

function errorText(code: CatalogFieldError, deliveredUnits: number): string {
  switch (code) {
    case "nameRequired":
      return m.errorNameRequired;
    case "nameTooLong":
      return fill(m.errorNameTooLong, { max: MAX_CATALOG_NAME_LENGTH });
    case "sponsorTooLong":
      return fill(m.errorSponsorTooLong, { max: MAX_CATALOG_SPONSOR_LENGTH });
    case "quantityInvalid":
      return fill(m.errorQuantityInvalid, { max: MAX_CATALOG_QUANTITY });
    case "quantityBelowDelivered":
      return fill(m.errorQuantityBelowDelivered, { n: deliveredUnits });
    case "logoInvalid":
      return fill(m.errorLogoInvalid, { max: MAX_CATALOG_LOGO_LENGTH });
  }
}

/** The server's copy when it sent one (e.g. the 409 texts), else `fallback`. */
function apiErrorText(err: unknown, fallback: string): string {
  return err instanceof PrizeCatalogApiError && err.serverMessage
    ? err.serverMessage
    : fallback;
}

/** Logo on a light tile (logos are drawn for light backgrounds), else the initial. */
function LogoTile({ src, name }: { src: string | null; name: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && src !== failedSrc;
  return (
    <span
      aria-hidden
      className={`grid h-11 w-11 flex-none place-items-center overflow-hidden rounded-lg ${
        showImage ? "bg-surface p-1.5" : "bg-white/10"
      }`}
    >
      {showImage ? (
        <img
          src={src}
          alt=""
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-contain"
        />
      ) : (
        <span className="text-base font-semibold text-tint">
          {name.trim().charAt(0).toUpperCase() || "?"}
        </span>
      )}
    </span>
  );
}

/**
 * Units left at a glance: one pip per unit (filled = still to give out) for
 * small quantities, a bar for large ones.
 */
function StockMeter({ prize }: { prize: Prize }) {
  const remaining = Math.max(0, prize.remaining);
  if (prize.quantity <= MAX_PIPS) {
    return (
      <span aria-hidden className="flex flex-wrap justify-end gap-1">
        {Array.from({ length: prize.quantity }, (_, i) => (
          <span
            key={i}
            className={`h-2 w-2 rounded-full ${
              i < remaining ? "bg-primary" : "ring-1 ring-inset ring-white/25"
            }`}
          />
        ))}
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="block h-2 w-28 overflow-hidden rounded-full bg-white/10"
    >
      <span
        className="block h-full rounded-full bg-primary"
        style={{ width: `${(remaining / prize.quantity) * 100}%` }}
      />
    </span>
  );
}

type FormProps = {
  /** The prize being edited, or null for a new one. */
  prize: Prize | null;
  saving: boolean;
  error: string | null;
  onSubmit: (draft: CatalogDraft) => void;
  onCancel: () => void;
};

/** Add / edit form. Errors show after the first submit attempt. */
function PrizeForm({ prize, saving, error, onSubmit, onCancel }: FormProps) {
  const uid = useId();
  const [draft, setDraft] = useState<CatalogDraft>(() =>
    toCatalogDraft(prize ?? undefined),
  );
  const [attempted, setAttempted] = useState(false);
  const deliveredUnits = prize ? delivered(prize) : 0;
  const validation = validateCatalogDraft(draft, deliveredUnits);
  const errors: CatalogDraftValidation["errors"] = attempted
    ? validation.errors
    : {};
  const logoPreview = validation.errors.logoUrl ? null : draft.logoUrl.trim();

  function set(field: keyof CatalogDraft, value: string) {
    setDraft((d) => ({ ...d, [field]: value }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    if (validation.value && !saving) onSubmit(draft);
  }

  const ids = {
    heading: `${uid}-heading`,
    name: `${uid}-name`,
    sponsor: `${uid}-sponsor`,
    quantity: `${uid}-quantity`,
    logoUrl: `${uid}-logo`,
    logoHint: `${uid}-logo-hint`,
  };
  const errId = (field: keyof CatalogDraft) => `${uid}-${field}-err`;
  const describedBy = (field: keyof CatalogDraft, extra?: string) =>
    [errors[field] ? errId(field) : null, extra].filter(Boolean).join(" ") ||
    undefined;

  const fieldError = (field: keyof CatalogDraft) => {
    const code = errors[field];
    return code ? (
      <p id={errId(field)} role="alert" className="mt-1 text-xs text-error">
        {errorText(code, deliveredUnits)}
      </p>
    ) : null;
  };

  const label = "mb-1 block text-xs font-medium text-white/60";

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={ids.heading}
      className="space-y-3 rounded-xl bg-white/5 p-4 ring-1 ring-primary/60"
    >
      <h4 id={ids.heading} className="text-sm font-semibold text-tint">
        {prize ? fill(m.editHeading, { name: prize.name }) : m.addHeading}
      </h4>

      <div>
        <label htmlFor={ids.name} className={label}>
          {m.nameLabel}
        </label>
        <input
          id={ids.name}
          type="text"
          autoFocus
          value={draft.name}
          placeholder={m.namePlaceholder}
          aria-invalid={errors.name !== undefined}
          aria-describedby={describedBy("name")}
          onChange={(e) => set("name", e.target.value)}
          className={`${INPUT} ${FOCUS_RING}`}
        />
        {fieldError("name")}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label htmlFor={ids.sponsor} className={label}>
            {m.sponsorLabel}
          </label>
          <input
            id={ids.sponsor}
            type="text"
            value={draft.sponsor}
            placeholder={m.sponsorPlaceholder}
            aria-invalid={errors.sponsor !== undefined}
            aria-describedby={describedBy("sponsor")}
            onChange={(e) => set("sponsor", e.target.value)}
            className={`${INPUT} ${FOCUS_RING}`}
          />
          {fieldError("sponsor")}
        </div>
        <div className="sm:w-28">
          <label htmlFor={ids.quantity} className={label}>
            {m.quantityLabel}
          </label>
          <input
            id={ids.quantity}
            type="text"
            inputMode="numeric"
            value={draft.quantity}
            aria-invalid={errors.quantity !== undefined}
            aria-describedby={describedBy("quantity")}
            onChange={(e) => set("quantity", e.target.value)}
            className={`${INPUT} tabular-nums ${FOCUS_RING}`}
          />
          {fieldError("quantity")}
        </div>
      </div>

      <div>
        <label htmlFor={ids.logoUrl} className={label}>
          {m.logoLabel}
        </label>
        <div className="flex items-center gap-3">
          <input
            id={ids.logoUrl}
            type="text"
            value={draft.logoUrl}
            placeholder={m.logoPlaceholder}
            spellCheck={false}
            aria-invalid={errors.logoUrl !== undefined}
            aria-describedby={describedBy("logoUrl", ids.logoHint)}
            onChange={(e) => set("logoUrl", e.target.value)}
            className={`${INPUT} font-mono ${FOCUS_RING}`}
          />
          <LogoTile
            key={logoPreview ?? ""}
            src={logoPreview || null}
            name={draft.name}
          />
        </div>
        <p id={ids.logoHint} className="mt-1 text-xs text-white/50">
          {m.logoHint}
        </p>
        {fieldError("logoUrl")}
      </div>

      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3 pt-1">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className={`rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition hover:text-white disabled:opacity-40 ${FOCUS_RING}`}
        >
          {m.cancel}
        </button>
        <button
          type="submit"
          disabled={saving}
          className={`rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
        >
          {saving ? m.saving : prize ? m.save : m.create}
        </button>
      </div>
    </form>
  );
}

type Editing = { mode: "new" } | { mode: "edit"; id: string } | null;

type Props = {
  catalog: PrizeCatalog;
  onClose: () => void;
};

/**
 * Prize catalog editor ("Prizes" in the header menu): every prize with the
 * units left, plus add / edit / delete. Each change is saved right away
 * through /api/prizes. Esc closes it except while a write is in flight.
 */
export function PrizeCatalogModal({ catalog, onClose }: Props) {
  const titleId = useId();
  const hintId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const [editing, setEditing] = useState<Editing>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{
    id: string;
    message: string;
  } | null>(null);

  const busy = saving || deletingId !== null;
  const requestClose = useCallback(() => {
    if (!busy) onClose();
  }, [busy, onClose]);
  useDialog(dialogRef, closeRef, requestClose);

  function startEditing(next: Editing) {
    if (busy) return;
    setEditing(next);
    setFormError(null);
    setRowError(null);
  }

  async function save(draft: CatalogDraft) {
    const target =
      editing?.mode === "edit"
        ? (catalog.prizes.find((p) => p.id === editing.id) ?? null)
        : null;
    // Deleted meanwhile (another tab): never fall through to creating a copy.
    if (editing?.mode === "edit" && !target) {
      setFormError(m.routeNotFound);
      return;
    }
    const { value } = validateCatalogDraft(
      draft,
      target ? delivered(target) : 0,
    );
    if (!value || saving) return;
    setSaving(true);
    setFormError(null);
    try {
      if (target) await catalog.update(target.id, value);
      else await catalog.create(value);
      setEditing(null);
    } catch (err) {
      setFormError(apiErrorText(err, m.saveFailed));
      // A 409/404 means the list is stale (new winners, a deleted prize).
      catalog.reload().catch(() => undefined);
    } finally {
      setSaving(false);
    }
  }

  async function remove(prize: Prize) {
    if (busy) return;
    if (!window.confirm(fill(m.confirmDelete, { name: prize.name }))) return;
    setDeletingId(prize.id);
    setRowError(null);
    try {
      await catalog.remove(prize.id);
      if (editing?.mode === "edit" && editing.id === prize.id) {
        setEditing(null);
      }
    } catch (err) {
      setRowError({ id: prize.id, message: apiErrorText(err, m.deleteFailed) });
      catalog.reload().catch(() => undefined);
    } finally {
      setDeletingId(null);
    }
  }

  const rowAction = (action: string, name: string) =>
    fill(m.rowActionAriaLabel, { action, name });

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={hintId}
        aria-busy={busy}
        className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-2xl border border-white/10 bg-ink text-left text-white shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <h3 id={titleId} className="text-base font-semibold text-tint">
            {m.heading}
          </h3>
          <button
            ref={closeRef}
            onClick={requestClose}
            disabled={busy}
            className={`rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/20 disabled:opacity-40 ${FOCUS_RING}`}
          >
            {m.close}
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          <p id={hintId} className="text-xs text-white/50">
            {m.hint}
          </p>

          {catalog.loadFailed && (
            <p role="alert" className="text-sm text-error">
              {m.loadFailed}
            </p>
          )}

          {catalog.prizes.length === 0 && editing?.mode !== "new" && (
            <p className="rounded-xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-white/60">
              {m.empty}
            </p>
          )}

          {catalog.prizes.length > 0 && (
            <ul className="divide-y divide-white/10">
              {catalog.prizes.map((prize) => {
                if (editing?.mode === "edit" && editing.id === prize.id) {
                  return (
                    <li key={prize.id} className="py-3">
                      <PrizeForm
                        prize={prize}
                        saving={saving}
                        error={formError}
                        onSubmit={save}
                        onCancel={() => startEditing(null)}
                      />
                    </li>
                  );
                }
                const soldOut = prize.remaining <= 0;
                const stock = soldOut
                  ? fill(m.soldOut, { quantity: prize.quantity })
                  : fill(m.remaining, {
                      remaining: prize.remaining,
                      quantity: prize.quantity,
                    });
                const error = rowError?.id === prize.id ? rowError : null;
                return (
                  <li key={prize.id} className="flex items-start gap-3 py-3">
                    <LogoTile src={prize.logoUrl} name={prize.name} />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-sm font-semibold ${
                          soldOut ? "text-white/50" : "text-white"
                        }`}
                      >
                        {prize.name}
                      </p>
                      {prize.sponsor && (
                        <p className="truncate text-xs text-white/50">
                          {prize.sponsor}
                        </p>
                      )}
                      <div className="-ml-2.5 mt-1 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            startEditing({ mode: "edit", id: prize.id })
                          }
                          disabled={busy}
                          aria-label={rowAction(m.edit, prize.name)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium text-white/80 transition hover:bg-white/10 hover:text-white disabled:opacity-40 ${FOCUS_RING}`}
                        >
                          {m.edit}
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(prize)}
                          disabled={busy}
                          aria-label={rowAction(m.delete, prize.name)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium text-white/60 transition hover:bg-error/15 hover:text-error disabled:opacity-40 ${FOCUS_RING}`}
                        >
                          {deletingId === prize.id ? m.deleting : m.delete}
                        </button>
                      </div>
                      {error && (
                        <p role="alert" className="mt-1 text-xs text-error">
                          {error.message}
                        </p>
                      )}
                    </div>
                    <div
                      title={stock}
                      className="flex flex-none flex-col items-end gap-2 pt-0.5"
                    >
                      <p className="text-right">
                        <span className="sr-only">{stock}</span>
                        <span
                          aria-hidden
                          className={`text-2xl font-semibold leading-none tabular-nums ${
                            soldOut ? "text-white/40" : "text-tint"
                          }`}
                        >
                          {Math.max(0, prize.remaining)}
                        </span>
                        <span
                          aria-hidden
                          className="ml-1 text-xs tabular-nums text-white/50"
                        >
                          / {prize.quantity}
                        </span>
                      </p>
                      <StockMeter prize={prize} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {editing?.mode === "new" && (
            <PrizeForm
              prize={null}
              saving={saving}
              error={formError}
              onSubmit={save}
              onCancel={() => startEditing(null)}
            />
          )}
        </div>

        <footer className="flex justify-end gap-3 border-t border-white/10 px-6 py-4">
          <button
            type="button"
            onClick={() => startEditing({ mode: "new" })}
            disabled={busy || editing?.mode === "new"}
            className={`rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
          >
            {m.addPrize}
          </button>
        </footer>
      </div>
    </div>
  );
}
