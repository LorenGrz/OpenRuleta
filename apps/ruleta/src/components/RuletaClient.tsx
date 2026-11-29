"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

import { siteConfig } from "@openruleta/config";
import type { ParticipantInput } from "@openruleta/core";
import { Wordmark } from "@openruleta/ui";

import { AppModeToggle } from "@/components/AppModeToggle";
import { BatchRevealModal } from "@/components/BatchRevealModal";
import { CollaboratorCarousel } from "@/components/CollaboratorCarousel";
import { DrawModeSelector } from "@/components/draw/DrawModeSelector";
import { getDrawMode } from "@/components/draw/registry";
import type { DrawModeId } from "@/components/draw/types";
import { useDrawMode } from "@/components/draw/useDrawMode";
import { useReducedMotion } from "@/components/draw/useReducedMotion";
import { EditableTitle, useRaffleTitle } from "@/components/EditableTitle";
import { HeaderMenu } from "@/components/HeaderMenu";
import { ImportCsvModal } from "@/components/ImportCsvModal";
import { EmailPreviewModal } from "@/components/EmailPreviewModal";
import { ParticipantsPanel } from "@/components/ParticipantsPanel";
import { PrizeCatalogModal } from "@/components/PrizeCatalogModal";
import { QrOverlay } from "@/components/QrOverlay";
import { SponsorCarousel } from "@/components/SponsorCarousel";
import { WinnerModal } from "@/components/WinnerModal";
import { WinnersModal } from "@/components/WinnersModal";
import { usePrizeCatalog } from "@/components/usePrizeCatalog";
import {
  FREE_DRAW,
  useBatchDraw,
  useBatchSetup,
  type Batch,
} from "@/components/useBatchDraw";
import { useSoundPreference } from "@/components/useSoundPreference";
import { downloadCsv, toCsv } from "@/lib/csv";
import { planAbsent } from "@/lib/batchDrawState";
import { pickWinners } from "@/lib/pickWinners";
import { redrawSlot } from "@/lib/redrawSlot";
import { winnersCsvRows } from "@/lib/winnersByPrize";
import { useWinnerNotification } from "@/lib/useWinnerNotification";
import { useSoundEngine } from "@/lib/sound/useSoundEngine";
import {
  confirmWinner as confirmWinnerApi,
  deleteAllParticipants as deleteAllApi,
  deleteParticipant as deleteParticipantApi,
  fetchParticipants,
  importParticipants as importParticipantsApi,
  resetWinners as resetWinnersApi,
  setWinnerPrize as setWinnerPrizeApi,
  undoWinner as undoWinnerApi,
  type Participant,
  type Prize,
} from "@/lib/api";

const POLL_MS = 5000;
const m = siteConfig.ruleta.messages;
const bm = siteConfig.ruleta.batchDraw.messages;
const fill = (s: string, vars: Record<string, string>) =>
  Object.entries(vars).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, v), s);

function csvFilename(prefix: string): string {
  return `${prefix}-${new Date().toISOString().slice(0, 10)}.csv`;
}

// The sponsor column comes from the catalog by `prizeId` (empty without one).
function downloadWinnersCsv(winners: Participant[], prizes: Prize[]): void {
  const csv = toCsv(
    siteConfig.ruleta.csv.headers,
    winnersCsvRows(winners, prizes),
  );
  downloadCsv(csvFilename(siteConfig.ruleta.csv.filenamePrefix), csv);
}

// All participants, winners included — the full document is exported raw (not
// masked). The full value does reach the operator's browser through the local
// API (/api/participants), but it is only rendered in the CSVs: on-screen it
// stays masked because the screen is projected.
function downloadParticipantsCsv(participants: Participant[]): void {
  const csv = toCsv(
    siteConfig.ruleta.csv.participantsHeaders,
    participants.map((p) => [
      p.name,
      p.email,
      p.document,
      p.createdAt,
      p.wonAt ?? "",
      p.prize ?? "",
    ]),
  );
  downloadCsv(
    csvFilename(siteConfig.ruleta.csv.participantsFilenamePrefix),
    csv,
  );
}

type Props = {
  /** Session-only skips, owned by RuletaApp so they survive a mode switch. */
  skipIds: Set<string>;
  setSkipIds: Dispatch<SetStateAction<Set<string>>>;
};

export function RuletaClient({ skipIds, setSkipIds }: Props) {
  const [participants, setParticipants] = useState<Participant[]>([]);
  // Seeds the winner modal's prize field so the operator doesn't retype what
  // is being raffled.
  const raffleTitle = useRaffleTitle();

  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showWinners, setShowWinners] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showPrizeCatalog, setShowPrizeCatalog] = useState(false);
  // Prize catalog (database). Empty by default: the draw below is unchanged.
  const prizeCatalog = usePrizeCatalog();
  const [soundOn, toggleSound] = useSoundPreference();
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [spinning, setSpinning] = useState(false);
  const [modalWinner, setModalWinner] = useState<Participant | null>(null);

  // Frozen list the current spin resolves against.
  const poolRef = useRef<Participant[]>([]);
  const pendingIndexRef = useRef(0);
  // Batch drawn by the current spin (a catalog prize was chosen), revealed
  // on settle instead of the single-winner modal.
  const pendingBatchRef = useRef<Batch | null>(null);
  // True only while a spin's animation is actually in flight (I2): guards
  // handleSettled against a stray call from a remounted draw mode (e.g. one
  // triggered by a mode switch from another tab) reopening/rewinding the
  // winner modal.
  const spinningRef = useRef(false);

  // Draw modes only animate towards the winner spin() already picked.
  const [drawMode, setDrawMode] = useDrawMode();
  const [draw, setDraw] = useState<{
    runId: number;
    pool: Participant[];
    winnerIndex: number;
    // Mode locked in at spin() time (I2): a mode switch from another tab
    // must not remount the running scene mid-draw.
    mode: DrawModeId;
  } | null>(null);
  const sound = useSoundEngine(soundOn);
  const reducedMotion = useReducedMotion();

  const winners = useMemo(
    () =>
      participants
        .filter((p) => p.wonAt)
        .sort((a, b) => (b.wonAt ?? "").localeCompare(a.wonAt ?? "")),
    [participants],
  );

  const activePool = useMemo(
    () => participants.filter((p) => !p.wonAt && !skipIds.has(p.id)),
    [participants, skipIds],
  );

  // Batch draw (catalog prize + N). With an empty catalog `batchSetup.prize`
  // is null and the single-winner draw below is unchanged.
  const batchDraw = useBatchDraw();
  const batchSetup = useBatchSetup(prizeCatalog.prizes, activePool.length);
  const batchOpen = batchDraw.batch !== null;
  // A drawn result (one winner or a batch) is waiting on the operator.
  const awaitingConfirm = modalWinner !== null || batchOpen;

  const newestId = useMemo(() => {
    if (participants.length === 0) return null;
    return participants.reduce((a, b) => (a.createdAt >= b.createdAt ? a : b))
      .id;
  }, [participants]);

  const applyList = useCallback((list: Participant[]) => {
    setParticipants(list);
    setLastUpdated(new Date());
    setLoadError(null);
  }, []);

  const reload = useCallback(async () => {
    const data = await fetchParticipants();
    applyList(data.participants);
  }, [applyList]);

  // Winner email (simulated): keep the open winner modal and the list fresh.
  const notification = useWinnerNotification({
    onNotified: useCallback(
      (id: string, notifiedAt: string) => {
        setModalWinner((w) => (w && w.id === id ? { ...w, notifiedAt } : w));
        reload().catch(() => setLoadError(m.loadFailed));
      },
      [reload],
    ),
  });

  // Initial fetch + auto-poll. setState only inside promise callbacks; polling
  // pauses while spinning, a modal is open, or a write is in flight.
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      fetchParticipants()
        .then((data) => {
          if (!cancelled) applyList(data.participants);
        })
        .catch(() => {
          if (!cancelled) setLoadError(m.loadFailed);
        });
    };

    run();
    const id = setInterval(() => {
      if (!spinning && !modalWinner && !batchOpen && !busy) run();
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [spinning, modalWinner, batchOpen, busy, applyList]);

  async function manualRefresh() {
    setRefreshing(true);
    try {
      await reload();
    } catch {
      setLoadError(m.loadFailed);
    } finally {
      setRefreshing(false);
    }
  }

  const canSpin =
    activePool.length > 0 &&
    !spinning &&
    !awaitingConfirm &&
    !busy &&
    (batchSetup.prize === null || batchSetup.count !== null);
  // The frozen pool and winner stay on stage until the winner is confirmed or skipped.
  const drawInFlight = draw !== null && (spinning || awaitingConfirm);
  // While a draw is in flight, keep rendering the mode it was spun with
  // (I2): a mode switch from another tab must not remount the running
  // scene, which would replay its animation and call onSettled() again.
  const renderedDrawMode = drawInFlight ? draw.mode : drawMode;
  const ActiveDrawMode = getDrawMode(renderedDrawMode).Component;

  function spin() {
    if (!canSpin) return;
    const pool = activePool;
    let idx: number;
    const { prize, count } = batchSetup;
    if (prize && count !== null) {
      // The animation lands on the batch's first winner.
      const slots = pickWinners(pool, count, []);
      if (slots.length === 0) return;
      idx = pool.indexOf(slots[0]);
      pendingBatchRef.current = { prize, slots };
    } else {
      idx = Math.floor(Math.random() * pool.length);
      pendingBatchRef.current = null;
    }
    poolRef.current = pool;
    pendingIndexRef.current = idx;

    sound.unlock();
    spinningRef.current = true;
    setDraw((prev) => ({
      runId: (prev?.runId ?? 0) + 1,
      pool,
      winnerIndex: idx,
      mode: drawMode,
    }));
    setSpinning(true);
  }

  // Enter spins (projector-friendly), unless the operator is typing, a
  // focused button would already handle Enter itself, or a dialog is open.
  const spinRef = useRef(spin);
  useEffect(() => {
    spinRef.current = spin;
  });
  const overlayOpen =
    showQr ||
    showWinners ||
    showImport ||
    showPrizeCatalog ||
    notification.state.status !== "idle";
  useEffect(() => {
    if (overlayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const el = e.target as HTMLElement | null;
      if (
        el?.closest(
          "input, textarea, select, button, a, [contenteditable], [role=dialog]",
        )
      ) {
        return;
      }
      e.preventDefault();
      spinRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlayOpen]);

  function handleSettled() {
    // Ignore a call with no spin in flight (I2): a remounted draw mode
    // replays its animation to completion, which would otherwise reopen
    // the winner modal or rewind it to the "confirm" step after it settled.
    if (!spinningRef.current) return;
    spinningRef.current = false;
    setSpinning(false);
    const batch = pendingBatchRef.current;
    if (batch) {
      pendingBatchRef.current = null;
      batchDraw.open(batch.prize, batch.slots);
      return;
    }
    const w = poolRef.current[pendingIndexRef.current];
    if (w) setModalWinner(w);
  }

  // "Absent → redraw": the absentee joins the skipped (they survive a mode
  // switch, like "remove and draw again") and only their place is redrawn.
  function markAbsent(index: number) {
    const batch = batchDraw.batch;
    if (!batch || batchDraw.confirming) return;
    const plan = planAbsent(batch.slots, index, skipIds);
    if (!plan) return;
    setSkipIds((s) => new Set(s).add(plan.absentId));
    // `skipIds` is not updated until the next render: `plan.skipIds` already
    // holds the absentee.
    batchDraw.replaceSlot(
      index,
      redrawSlot(batch.slots, index, activePool, plan.skipIds)[index] ?? null,
    );
  }

  async function confirmBatch() {
    const result = await batchDraw.confirm();
    if (result === "ignored") return;
    // Units left moved (or the stock was stale): refresh it either way.
    prizeCatalog.reload().catch(() => undefined);
    if (result === "failed") {
      // A 409 means the list is stale too (someone already won elsewhere).
      reload().catch(() => undefined);
      return;
    }
    batchSetup.resetCount();
    setBusy(true);
    setLoadError(null);
    try {
      await reload();
    } catch {
      setLoadError(m.reloadFailed);
    } finally {
      setBusy(false);
    }
  }

  async function confirmWinner(prize: string) {
    if (!modalWinner || busy) return;
    setBusy(true);
    setLoadError(null);
    try {
      const confirmed = await confirmWinnerApi(modalWinner.id, prize);
      // Keep the modal open on its post-confirm step (notify by email). This
      // must happen even if the refresh below fails (M1): the winner is
      // already confirmed server-side, so a failed refresh is a separate,
      // lesser problem and must not be reported as a failed confirmation.
      setModalWinner(confirmed);
    } catch {
      setLoadError(m.confirmFailed);
      setBusy(false);
      return;
    }
    try {
      await reload();
    } catch {
      setLoadError(m.reloadFailed);
    } finally {
      setBusy(false);
    }
  }

  async function editPrize(id: string, name: string, current: string | null) {
    if (busy) return;
    const next = window.prompt(
      fill(m.editPrizePrompt, { name }),
      current ?? "",
    );
    if (next === null) return;
    setBusy(true);
    try {
      await setWinnerPrizeApi(id, next);
      await reload();
    } catch {
      setLoadError(m.prizeFailed);
    } finally {
      setBusy(false);
    }
  }

  function removeAndReopen() {
    if (!modalWinner) return;
    setSkipIds((s) => new Set(s).add(modalWinner.id));
    setModalWinner(null);
  }

  async function undoWinner(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      await undoWinnerApi(id);
      // The undone winner gives its catalog unit back.
      prizeCatalog.reload().catch(() => undefined);
      await reload();
    } catch {
      setLoadError(m.undoFailed);
    } finally {
      setBusy(false);
    }
  }

  async function deleteParticipant(id: string, name: string) {
    if (deletingId || busy) return;
    if (!window.confirm(fill(m.confirmDelete, { name }))) return;
    setDeletingId(id);
    try {
      await deleteParticipantApi(id);
      setSkipIds((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
      await reload();
    } catch {
      setLoadError(m.deleteFailed);
    } finally {
      setDeletingId(null);
    }
  }

  async function deleteAllParticipants() {
    if (deletingAll || busy) return;
    const n = participants.length;
    if (n === 0) return;
    if (!window.confirm(fill(m.confirmDeleteAll, { n: String(n) }))) return;
    setDeletingAll(true);
    try {
      await deleteAllApi();
      setSkipIds(new Set());
      await reload();
    } catch {
      setLoadError(m.deleteAllFailed);
    } finally {
      setDeletingAll(false);
    }
  }

  function openImport() {
    if (spinning || awaitingConfirm || busy) return;
    setShowImport(true);
  }

  function openPrizeCatalog() {
    if (spinning || awaitingConfirm || busy) return;
    setShowPrizeCatalog(true);
    // `remaining` moves with every confirmed / undone winner: refresh on open.
    prizeCatalog.reload().catch(() => undefined);
  }

  // The winners modal groups by catalog prize with `remaining`: refresh it
  // every time the modal opens.
  const reloadPrizeCatalog = prizeCatalog.reload;
  useEffect(() => {
    if (showWinners) reloadPrizeCatalog().catch(() => undefined);
  }, [showWinners, reloadPrizeCatalog]);

  // Resolves with the server summary; rejects when the import fails so the
  // modal can show the error and keep its preview. `busy` pauses the polling.
  async function runImport(rows: ParticipantInput[]) {
    setBusy(true);
    try {
      const result = await importParticipantsApi(rows);
      try {
        await reload();
      } catch {
        setLoadError(m.loadFailed);
      }
      return result;
    } finally {
      setBusy(false);
    }
  }

  async function resetRound() {
    if (busy) return;
    const msg =
      winners.length > 0
        ? fill(m.confirmResetWithWinners, { n: String(winners.length) })
        : m.confirmReset;
    if (!window.confirm(msg)) return;
    setBusy(true);
    try {
      await resetWinnersApi();
      setSkipIds(new Set());
      await reload();
    } catch {
      setLoadError(m.resetFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-dvh flex-col bg-[#050505] text-white">
      <header className="flex min-h-16 flex-none flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/10 px-4 py-2 lg:px-6">
        <Wordmark
          src={siteConfig.assets.logo}
          alt={siteConfig.name}
          className="h-11"
        />
        <div className="flex flex-wrap items-center justify-end gap-2 lg:gap-3">
          <AppModeToggle
            disabled={
              spinning ||
              awaitingConfirm ||
              busy ||
              overlayOpen ||
              deletingId !== null ||
              deletingAll
            }
          />
          <DrawModeSelector
            value={drawMode}
            onChange={setDrawMode}
            disabled={spinning || awaitingConfirm}
          />
          <button
            onClick={() => setShowQr(true)}
            className="whitespace-nowrap rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/20"
          >
            {m.showQr}
          </button>
          <span className="hidden items-center gap-1.5 whitespace-nowrap rounded-md bg-green-500/10 xl:inline-flex px-2 py-1 text-xs font-medium text-green-400 ring-1 ring-inset ring-green-500/20">
            <span className="h-1.5 w-1.5 rounded-full bg-green-400" />
            {m.privateBadge}
          </span>
          <HeaderMenu
            onRefresh={manualRefresh}
            refreshing={refreshing}
            onExportParticipantsCsv={() =>
              downloadParticipantsCsv(participants)
            }
            onImportCsv={openImport}
            importDisabled={spinning || awaitingConfirm || busy}
            onPrizeCatalog={openPrizeCatalog}
            prizeCatalogDisabled={spinning || awaitingConfirm || busy}
            onDeleteAll={deleteAllParticipants}
            deletingAll={deletingAll}
            soundOn={soundOn}
            onToggleSound={toggleSound}
          />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        <main className="relative flex h-[85dvh] min-h-[560px] flex-none flex-col overflow-hidden md:h-auto md:min-h-0 md:flex-1">
          <div className="flex-none pt-3">
            <SponsorCarousel />
          </div>

          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 py-4 lg:gap-6 lg:px-8 lg:py-6">
            <EditableTitle />

            {/* The wheel caps at its compact size so title + wheel + Spin sit
                centred as one block, and shrinks on short screens; the other
                modes fill the stage. */}
            <div
              className={`flex min-h-0 w-full flex-1 items-center justify-center ${
                renderedDrawMode === "wheel"
                  ? "max-h-[460px] [container-type:size]"
                  : ""
              }`}
            >
              <ActiveDrawMode
                key={renderedDrawMode}
                pool={drawInFlight ? draw.pool : activePool}
                winnerIndex={drawInFlight ? draw.winnerIndex : null}
                runId={draw?.runId ?? 0}
                onSettled={handleSettled}
                sound={sound}
                reducedMotion={reducedMotion}
              />
            </div>

            <div className="flex flex-none flex-col items-center gap-2 lg:gap-3">
              {prizeCatalog.prizes.length > 0 && (
                <fieldset
                  disabled={spinning || awaitingConfirm || busy}
                  className="flex flex-wrap items-end justify-center gap-2 disabled:opacity-50"
                >
                  <label className="flex flex-col gap-1 text-left">
                    <span className="text-xs font-medium text-white/60">
                      {bm.prizeLabel}
                    </span>
                    <select
                      value={batchSetup.selectValue}
                      onChange={(e) => batchSetup.selectPrize(e.target.value)}
                      className="max-w-[min(22rem,80vw)] rounded-lg border border-white/15 bg-ink px-3 py-2 text-sm text-white outline-none transition focus:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
                    >
                      {prizeCatalog.prizes.map((p) => (
                        <option
                          key={p.id}
                          value={p.id}
                          disabled={p.remaining <= 0}
                        >
                          {p.remaining > 0
                            ? fill(bm.prizeOption, {
                                name: p.name,
                                left: String(p.remaining),
                              })
                            : fill(bm.soldOutOption, { name: p.name })}
                        </option>
                      ))}
                      <option value={FREE_DRAW}>{bm.freeOption}</option>
                    </select>
                  </label>
                  {batchSetup.prize && (
                    <label className="flex flex-col gap-1 text-left">
                      <span className="text-xs font-medium text-white/60">
                        {bm.countLabel}{" "}
                        <span className="text-white/40">
                          {fill(bm.countHint, {
                            max: String(batchSetup.max),
                          })}
                        </span>
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={batchSetup.max}
                        step={1}
                        value={batchSetup.countValue}
                        onChange={(e) =>
                          batchSetup.setCountValue(e.target.value)
                        }
                        onBlur={batchSetup.normalizeCount}
                        aria-invalid={batchSetup.count === null}
                        className="w-24 rounded-lg border border-white/15 bg-ink px-3 py-2 text-sm tabular-nums text-white outline-none transition focus:border-primary aria-[invalid=true]:border-error focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
                      />
                    </label>
                  )}
                </fieldset>
              )}

              <button
                onClick={spin}
                disabled={!canSpin}
                className="rounded-pill bg-primary px-10 py-4 sm:px-14 text-sm font-semibold uppercase tracking-wider text-white shadow-lg transition hover:scale-105 hover:bg-primary-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
              >
                {spinning ? m.spinning : m.spin}
              </button>

              {(winners.length > 0 || skipIds.size > 0) && (
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                  {winners.length > 0 && (
                    <button
                      onClick={() => setShowWinners(true)}
                      className="rounded-lg bg-white/10 px-4 py-2 text-sm font-medium text-white/90 transition hover:bg-white/20"
                    >
                      {fill(m.viewWinners, { n: String(winners.length) })}
                    </button>
                  )}

                  <button
                    onClick={resetRound}
                    disabled={busy}
                    className="text-sm text-white/50 underline transition hover:text-white disabled:opacity-40"
                  >
                    {m.resetDraw}
                  </button>
                </div>
              )}

              {activePool.length === 0 && participants.length > 0 && (
                <p className="text-sm text-white/50">{m.poolEmpty}</p>
              )}
              {participants.length === 0 && (
                <p className="text-sm text-white/50">{m.noParticipants}</p>
              )}
              {loadError && <p className="text-sm text-error">{loadError}</p>}
            </div>
          </div>

          <div className="flex-none pb-3">
            <CollaboratorCarousel />
          </div>
        </main>

        <div className="h-[70dvh] w-full flex-none md:h-auto md:w-80 lg:w-96">
          <ParticipantsPanel
            participants={participants}
            removedIds={skipIds}
            newestId={newestId}
            lastUpdated={lastUpdated}
            onDelete={deleteParticipant}
            deletingId={deletingId}
          />
        </div>
      </div>

      {modalWinner && (
        <WinnerModal
          winner={modalWinner}
          busy={busy}
          defaultPrize={raffleTitle}
          onConfirm={confirmWinner}
          onSpinAgain={removeAndReopen}
          onCancel={() => setModalWinner(null)}
          onNotify={() => notification.notify(modalWinner)}
          onClose={() => setModalWinner(null)}
        />
      )}

      {batchDraw.batch && (
        <BatchRevealModal
          prize={batchDraw.batch.prize}
          slots={batchDraw.batch.slots}
          confirming={batchDraw.confirming}
          error={batchDraw.error}
          reducedMotion={reducedMotion}
          onConfirm={confirmBatch}
          onAbsent={markAbsent}
          onCancel={batchDraw.discard}
        />
      )}

      {showWinners && (
        <WinnersModal
          winners={winners}
          prizes={prizeCatalog.prizes}
          busy={busy}
          onClose={() => setShowWinners(false)}
          onExportCsv={() => downloadWinnersCsv(winners, prizeCatalog.prizes)}
          onUndo={undoWinner}
          onEditPrize={editPrize}
          onNotify={notification.notify}
        />
      )}

      {notification.state.status !== "idle" && (
        <EmailPreviewModal
          state={notification.state}
          onClose={notification.close}
          onRetry={() =>
            notification.state.status !== "idle" &&
            notification.notify(notification.state.participant)
          }
        />
      )}

      {showImport && (
        <ImportCsvModal
          onClose={() => setShowImport(false)}
          onImport={runImport}
        />
      )}

      {showPrizeCatalog && (
        <PrizeCatalogModal
          catalog={prizeCatalog}
          onClose={() => setShowPrizeCatalog(false)}
        />
      )}

      {showQr && <QrOverlay onClose={() => setShowQr(false)} />}
    </div>
  );
}
