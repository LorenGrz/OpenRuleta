/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useId, useRef, useState, type FormEvent } from "react";

import { siteConfig } from "@openruleta/config";
import {
  PRIZE_LOGO_URL_MAX_LENGTH,
  PRIZE_NAME_MAX_LENGTH,
  PRIZE_SPONSOR_MAX_LENGTH,
} from "@openruleta/core";

import { buttonClass } from "@/components/buttons";
import { FOCUS_RING } from "@/components/focusRing";
import { LogoPicker } from "@/components/LogoPicker";
import { NumberStepper } from "@/components/NumberStepper";
import { PrizeCatalogApiError, type Prize } from "@/lib/api";
import { fill } from "@/lib/fill";
import {
  MAX_CATALOG_QUANTITY,
  delivered,
  toCatalogDraft,
  validateCatalogDraft,
  type CatalogDraft,
  type CatalogDraftValidation,
  type CatalogFieldError,
} from "@/lib/prizeCatalog";

import { useConfirm } from "./ConfirmDialog";
import type { PrizeCatalog } from "./usePrizeCatalog";
import { useDialog } from "./useDialog";
import { MODAL_BACKDROP, MODAL_PANEL, MODAL_TITLE } from "@/components/modal";

const m = siteConfig.ruleta.prizeCatalog.messages;

const INPUT = `w-full rounded-lg border border-white/15 bg-panel-sunken px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-primary aria-[invalid=true]:border-error ${FOCUS_RING}`;
const LABEL =
  "mb-1.5 block text-xs font-semibold uppercase tracking-[0.16em] text-white/40";

function errorText(code: CatalogFieldError, deliveredUnits: number): string {
  switch (code) {
    case "nameRequired":
      return m.errorNameRequired;
    case "nameTooLong":
      return fill(m.errorNameTooLong, { max: PRIZE_NAME_MAX_LENGTH });
    case "sponsorTooLong":
      return fill(m.errorSponsorTooLong, { max: PRIZE_SPONSOR_MAX_LENGTH });
    case "quantityInvalid":
      return fill(m.errorQuantityInvalid, { max: MAX_CATALOG_QUANTITY });
    case "quantityBelowDelivered":
      return fill(m.errorQuantityBelowDelivered, { n: deliveredUnits });
    case "logoInvalid":
      return fill(m.errorLogoInvalid, { max: PRIZE_LOGO_URL_MAX_LENGTH });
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
        <span className="text-base font-semibold text-white/70">
          {name.trim().charAt(0).toUpperCase() || "?"}
        </span>
      )}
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
    logoLabel: `${uid}-logo`,
  };
  const errId = (field: keyof CatalogDraft) => `${uid}-${field}-err`;
  const describedBy = (field: keyof CatalogDraft) =>
    errors[field] ? errId(field) : undefined;

  const fieldError = (field: keyof CatalogDraft) => {
    const code = errors[field];
    return code ? (
      <p id={errId(field)} role="alert" className="mt-1 text-xs text-error">
        {errorText(code, deliveredUnits)}
      </p>
    ) : null;
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={ids.heading}
      className="space-y-4 rounded-xl border border-white/10 p-4"
    >
      <h4 id={ids.heading} className="text-sm font-semibold text-white">
        {prize ? fill(m.editHeading, { name: prize.name }) : m.addHeading}
      </h4>

      <div>
        <label htmlFor={ids.name} className={LABEL}>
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
          className={INPUT}
        />
        {fieldError("name")}
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex-1">
          <label htmlFor={ids.sponsor} className={LABEL}>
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
            className={INPUT}
          />
          {fieldError("sponsor")}
        </div>
        <div>
          <label htmlFor={ids.quantity} className={LABEL}>
            {m.quantityLabel}
          </label>
          <NumberStepper
            id={ids.quantity}
            value={draft.quantity}
            onChange={(value) => set("quantity", value)}
            min={Math.max(1, deliveredUnits)}
            max={MAX_CATALOG_QUANTITY}
            label={m.quantityLabel}
            invalid={errors.quantity !== undefined}
            describedBy={describedBy("quantity")}
          />
          {fieldError("quantity")}
        </div>
      </div>

      <div>
        <p id={ids.logoLabel} className={LABEL}>
          {m.logoLabel}
        </p>
        <LogoPicker
          value={draft.logoUrl}
          onChange={(path) => set("logoUrl", path)}
          labelledBy={ids.logoLabel}
          describedBy={describedBy("logoUrl")}
        />
        {fieldError("logoUrl")}
      </div>

      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className={buttonClass("ghost")}
        >
          {m.cancel}
        </button>
        <button
          type="submit"
          disabled={saving}
          className={buttonClass("primary")}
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
  const { confirm, dialog: confirmDialog } = useConfirm();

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
    const ok = await confirm({
      title: m.delete,
      message: fill(m.confirmDelete, { name: prize.name }),
      confirmLabel: m.delete,
      cancelLabel: m.cancel,
      danger: true,
    });
    if (!ok) return;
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
    <div className={MODAL_BACKDROP}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy}
        className={`flex max-h-[90vh] w-full max-w-xl flex-col text-left ${MODAL_PANEL}`}
      >
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <h3 id={titleId} className={MODAL_TITLE}>
            {m.heading}
          </h3>
          <button
            ref={closeRef}
            onClick={requestClose}
            disabled={busy}
            className={buttonClass("secondary", "sm")}
          >
            {m.close}
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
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
                  <li key={prize.id} className="py-3">
                    <div className="flex items-center gap-3">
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
                      </div>
                      <p
                        title={stock}
                        className={`flex-none text-sm font-semibold tabular-nums ${
                          soldOut ? "text-white/40" : "text-white"
                        }`}
                      >
                        <span className="sr-only">{stock}</span>
                        <span aria-hidden>
                          {Math.max(0, prize.remaining)}
                          <span className="font-normal text-white/40">
                            /{prize.quantity}
                          </span>
                        </span>
                      </p>
                      <div className="flex flex-none items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            startEditing({ mode: "edit", id: prize.id })
                          }
                          disabled={busy}
                          aria-label={rowAction(m.edit, prize.name)}
                          className={buttonClass("secondary", "sm")}
                        >
                          {m.edit}
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(prize)}
                          disabled={busy}
                          aria-label={rowAction(m.delete, prize.name)}
                          className={buttonClass("danger", "sm")}
                        >
                          {deletingId === prize.id ? m.deleting : m.delete}
                        </button>
                      </div>
                    </div>
                    {error && (
                      <p role="alert" className="mt-2 text-xs text-error">
                        {error.message}
                      </p>
                    )}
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

        <footer className="flex justify-end gap-2 border-t border-white/10 px-6 py-4">
          <button
            type="button"
            onClick={() => startEditing({ mode: "new" })}
            disabled={busy || editing?.mode === "new"}
            className={buttonClass("primary")}
          >
            {m.addPrize}
          </button>
        </footer>
      </div>
      {confirmDialog}
    </div>
  );
}
