"use client";

import {
  useCallback,
  useEffect,
  useId,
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
import { useConfirm } from "@/components/ConfirmDialog";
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
import { WinnersRail } from "@/components/draw/WinnersRail";
import { usePrizeCatalog } from "@/components/usePrizeCatalog";
import {
  FREE_DRAW,
  useBatchDraw,
  useBatchSetup,
  type Batch,
} from "@/components/useBatchDraw";
import { useSoundPreference } from "@/components/useSoundPreference";
import { downloadCsv, toCsv } from "@/lib/csv";
import { planRedraw, type RedrawReason } from "@/lib/batchDrawState";
import {
  chosenPrizeText,
  countLabelText,
  prizeOptionText,
} from "@/lib/batchSetup";
import { pickWinners } from "@/lib/pickWinners";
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
import { fill, plural } from "@/lib/fill";
import { buttonClass } from "@/components/buttons";
import { FOCUS_RING } from "@/components/focusRing";
import { NumberStepper } from "@/components/NumberStepper";

const POLL_MS = 5000;
/** Delay after Spin before the same button turns into "Skip". */
const SKIP_AFTER_MS = 800;
const m = siteConfig.ruleta.messages;
const bm = siteConfig.ruleta.batchDraw.messages;

// Winners / reset size on the control bar: lg on a phone (wrapping row) and
// from an 82rem bar, where two lg buttons always fit side by side in the
// right column; md between 51rem and 82rem, where they may have to stack in
// the reserved min-h-20 (two stacked md buttons: 2 x 36px + gap-2 = 80px).
const ROUND_ACTION_SIZE =
  "@min-[51rem]:px-4 @min-[51rem]:py-2 @min-[51rem]:text-sm @min-[82rem]:px-6 @min-[82rem]:py-3 @min-[82rem]:text-base";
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
  // Seeds the winner modal's prize field (empty catalog only) so the operator
  // doesn't retype what is being raffled.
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

  // Draw modes only animate towards the winners spin() already picked.
  const [drawMode, setDrawMode] = useDrawMode();
  const [draw, setDraw] = useState<{
    runId: number;
    pool: Participant[];
    // Pool indices of the winners, in reveal order (a batch's slot order).
    winnerIndices: number[];
    // Mode locked in at spin() time (I2): a mode switch from another tab
    // must not remount the running scene mid-draw.
    mode: DrawModeId;
    // Winners the animation has shown so far (the winners rail lists them).
    revealed: number;
    // The operator skipped the rest of the animation.
    skipped: boolean;
    // Skip is offered only a moment after Spin, so a double click (or a
    // repeated Enter) on the same button never skips the whole draw.
    skippable: boolean;
  } | null>(null);
  const sound = useSoundEngine(soundOn);
  const reducedMotion = useReducedMotion();
  // Every destructive action asks through the wheel's own dialog.
  const { confirm, dialog: confirmDialog, open: confirmOpen } = useConfirm();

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
  const countInputId = useId();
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
  const noParticipants = participants.length === 0;
  // A chosen catalog prize with no units left: it stays chosen, Spin is off.
  const soldOutPrize = batchSetup.soldOut ? batchSetup.prize : null;
  const countLabel = countLabelText(batchSetup, bm);
  const chosenPrize = chosenPrizeText(batchSetup, bm);
  const poolEmpty = activePool.length === 0 && !noParticipants;
  // Winners / reset show from the first winner or absentee of the round.
  const hasRoundActions = winners.length > 0 || skipIds.size > 0;
  // The frozen pool and winner stay on stage until the winner is confirmed or skipped.
  const drawInFlight = draw !== null && (spinning || awaitingConfirm);
  // While a draw is in flight, keep rendering the mode it was spun with
  // (I2): a mode switch from another tab must not remount the running
  // scene, which would replay its animation and call onSettled() again.
  const renderedDrawMode = drawInFlight ? draw.mode : drawMode;
  const renderedDrawModeDef = getDrawMode(renderedDrawMode);
  const ActiveDrawMode = renderedDrawModeDef.Component;
  // Several winners: one animation step each, listed as they come out (in
  // the stage's rail, or by the mode itself), and the rest can be skipped.
  const multiWinner = drawInFlight && draw.winnerIndices.length > 1;
  const showWinnersRail = multiWinner && !renderedDrawModeDef.listsWinners;
  const canSkip = spinning && multiWinner && draw.skippable && !draw.skipped;

  function spin() {
    if (!canSpin) return;
    const pool = activePool;
    let winnerIndices: number[];
    const { prize, count } = batchSetup;
    if (prize && count !== null) {
      // The animation shows every winner of the batch, in slot order.
      const slots = pickWinners(pool, count, []);
      if (slots.length === 0) return;
      winnerIndices = slots.map((s) => pool.indexOf(s));
      pendingBatchRef.current = { prize, slots };
    } else {
      winnerIndices = [Math.floor(Math.random() * pool.length)];
      pendingBatchRef.current = null;
    }
    poolRef.current = pool;
    pendingIndexRef.current = winnerIndices[0];

    sound.unlock();
    spinningRef.current = true;
    const runId = (draw?.runId ?? 0) + 1;
    setDraw({
      runId,
      pool,
      winnerIndices,
      mode: drawMode,
      revealed: 0,
      skipped: false,
      skippable: false,
    });
    setSpinning(true);
    if (winnerIndices.length > 1) {
      window.setTimeout(() => {
        setDraw((d) => (d?.runId === runId ? { ...d, skippable: true } : d));
      }, SKIP_AFTER_MS);
    }
  }

  // A draw mode showed winner k of the run in flight.
  function handleWinner(k: number) {
    if (!spinningRef.current) return;
    setDraw((d) =>
      d && !d.skipped ? { ...d, revealed: Math.max(d.revealed, k + 1) } : d,
    );
  }

  // "Skip": stop the animation where it is and open the result now.
  function skipDraw() {
    if (!canSkip) return;
    setDraw((d) =>
      d ? { ...d, skipped: true, revealed: d.winnerIndices.length } : d,
    );
    handleSettled();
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
    confirmOpen ||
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

  // "Redraw" (absent): the absentee joins the skipped (they survive a mode
  // switch, like "remove and draw again"). "Donated": the winner gives the
  // prize away and stays in the pool for the next one. Either way only their
  // place is redrawn, and never with them again in this batch.
  function redrawPlace(index: number, reason: RedrawReason) {
    const batch = batchDraw.batch;
    if (!batch || batchDraw.confirming) return;
    const plan = planRedraw(batch.slots, index, skipIds, reason);
    if (!plan) return;
    if (reason === "absent") {
      setSkipIds((s) => new Set(s).add(plan.leavingId));
    }
    // `skipIds` is not updated until the next render: `plan.skipIds` already
    // holds the absentee. The replacement is drawn inside the state update.
    batchDraw.replaceSlot(index, activePool, plan.skipIds);
  }

  async function confirmBatch() {
    const drawnPrizeId = batchDraw.batch?.prize.id ?? null;
    const result = await batchDraw.confirm();
    if (result === "ignored") return;
    // Units left moved (or the stock was stale): refresh it either way.
    prizeCatalog.reload().catch(() => undefined);
    if (result === "failed") {
      // A 409 means the list is stale too (someone already won elsewhere).
      reload().catch(() => undefined);
      return;
    }
    // The drawn prize becomes the explicit choice (`choiceAfterConfirm`):
    // once it runs out it stays chosen and blocks the spin.
    batchSetup.batchConfirmed(drawnPrizeId);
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
    const winner = winners.find((w) => w.id === id);
    const name = winner?.name ?? "";
    // Only a catalog prize goes back to the list; a free-text one just clears.
    const template = winner?.prizeId ? m.confirmUndo : m.confirmUndoFree;
    const ok = await confirm({
      title: m.undoWinner,
      message: fill(template, { name }),
      confirmLabel: m.undoWinner,
      danger: true,
    });
    if (!ok) return;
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
    const ok = await confirm({
      title: m.deleteEntry,
      message: fill(m.confirmDelete, { name }),
      confirmLabel: m.deleteEntry,
      danger: true,
    });
    if (!ok) return;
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
    const ok = await confirm({
      title: m.deleteAll,
      message: fill(m.confirmDeleteAll, { n: String(n) }),
      confirmLabel: m.deleteAll,
      danger: true,
      typeToConfirm: {
        word: m.deleteAllConfirmWord,
        label: fill(m.deleteAllConfirmLabel, { word: m.deleteAllConfirmWord }),
      },
    });
    if (!ok) return;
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
    const n = winners.length;
    const message =
      n > 0
        ? fill(
            plural(n, {
              one: m.confirmResetWithWinnersOne,
              other: m.confirmResetWithWinners,
            }),
            { n: String(n) },
          )
        : m.confirmReset;
    const ok = await confirm({
      title: m.resetDraw,
      message,
      confirmLabel: m.resetDraw,
      danger: n > 0,
    });
    if (!ok) return;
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
            className={`whitespace-nowrap ${buttonClass("secondary")}`}
          >
            {m.showQr}
          </button>
          <span className="hidden whitespace-nowrap rounded-md bg-green-500/10 px-2 py-1 text-xs font-medium text-green-400 ring-1 ring-inset ring-green-500/20 xl:inline-flex">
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

            {/* The wheel caps at 820px (and shrinks on short screens via
                its size container); the other modes fill the stage. A
                multi-winner draw adds the winners rail on the right from
                the Spin click (before any winner), so the draw mode is
                resized once, before it animates, never mid-draw. */}
            <div className="flex min-h-0 w-full flex-1 items-center gap-4">
              <div
                className={`flex h-full min-h-0 min-w-0 flex-1 items-center justify-center ${
                  renderedDrawMode === "wheel"
                    ? "max-h-[820px] [container-type:size]"
                    : ""
                }`}
              >
                <ActiveDrawMode
                  key={renderedDrawMode}
                  pool={drawInFlight ? draw.pool : activePool}
                  winnerIndices={drawInFlight ? draw.winnerIndices : null}
                  runId={draw?.runId ?? 0}
                  onWinner={handleWinner}
                  onSettled={handleSettled}
                  stopped={drawInFlight ? draw.skipped : false}
                  sound={sound}
                  reducedMotion={reducedMotion}
                />
              </div>
              {showWinnersRail && (
                <WinnersRail
                  names={draw.winnerIndices
                    .slice(0, draw.revealed)
                    .map((i) => draw.pool[i]?.name ?? "")}
                  total={draw.winnerIndices.length}
                />
              )}
            </div>

            {/* One control bar across the stage, in the order the operator
                uses it: prize + count → Spin → winners → reset. On a wide
                enough bar it is a three-column grid with Spin in the centre
                column, so Spin stays centred on the stage; the prize select
                takes the free width of its column and shrinks (and
                truncates) before prize + count would split; the chosen
                prize's whole name is on the line below. The
                winners / reset group sits in the right column, against Spin:
                side by side when they fit, stacked otherwise. That column is
                laid out (and its height reserved) before the buttons appear,
                so the first winner or absentee never grows the bar and the
                draw mode above keeps its size. A narrow bar wraps.
                The messages share one line below it. */}
            <div className="flex w-full flex-none flex-col items-center gap-2 lg:gap-3">
              <div className="@container w-full">
                <div className="flex w-full flex-wrap items-end justify-center gap-3 @min-[51rem]:grid @min-[51rem]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                  {prizeCatalog.prizes.length > 0 && (
                    <fieldset
                      disabled={spinning || awaitingConfirm || busy}
                      className="flex min-w-0 flex-nowrap items-end justify-center gap-2 disabled:opacity-50 @min-[51rem]:col-start-1 @min-[51rem]:justify-end"
                    >
                      <label className="flex min-w-0 max-w-[28rem] flex-1 flex-col gap-1 text-left">
                        <span className="truncate text-sm font-medium text-white/60">
                          {bm.prizeLabel}
                        </span>
                        {/* The chosen option shows only the name (its units
                            left sit on the count label, its whole name on the
                            line under the bar); the others keep them. */}
                        <select
                          value={batchSetup.selectValue}
                          onChange={(e) =>
                            batchSetup.selectPrize(e.target.value)
                          }
                          className={`h-11 w-full min-w-0 truncate rounded-lg border border-white/15 bg-panel-sunken px-3 text-base text-white outline-none transition focus:border-primary ${FOCUS_RING}`}
                        >
                          {prizeCatalog.prizes.map((p) => (
                            <option
                              key={p.id}
                              value={p.id}
                              disabled={p.remaining <= 0}
                            >
                              {prizeOptionText(p, batchSetup.selectValue, bm)}
                            </option>
                          ))}
                          <option value={FREE_DRAW}>{bm.freeOption}</option>
                        </select>
                      </label>
                      {countLabel !== null && (
                        <div className="flex flex-none flex-col gap-1 text-left">
                          <label
                            htmlFor={countInputId}
                            className="whitespace-nowrap text-sm font-medium text-white/60"
                          >
                            {countLabel}
                          </label>
                          <NumberStepper
                            id={countInputId}
                            value={batchSetup.countValue}
                            onChange={batchSetup.setCountValue}
                            onBlur={batchSetup.normalizeCount}
                            min={1}
                            max={batchSetup.max}
                            label={bm.countLabel}
                            invalid={batchSetup.count === null}
                            size="lg"
                          />
                        </div>
                      )}
                    </fieldset>
                  )}

                  <button
                    onClick={canSkip ? skipDraw : spin}
                    disabled={!canSkip && !canSpin}
                    className="flex-none whitespace-nowrap rounded-pill bg-primary px-16 py-5 text-base font-semibold uppercase tracking-wider text-white shadow-lg transition hover:scale-105 hover:bg-primary-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100 @min-[51rem]:col-start-2"
                  >
                    {canSkip ? bm.skip : spinning ? m.spinning : m.spin}
                  </button>

                  {/* Rendered even while empty from 51rem: min-h-20 covers
                      two stacked md buttons (80px) and one row of lg ones
                      (48px), so the row is as tall before the buttons appear
                      as after. */}
                  <div
                    className={`${hasRoundActions ? "flex" : "hidden @min-[51rem]:flex"} min-w-0 flex-wrap items-end justify-center gap-3 @min-[51rem]:col-start-3 @min-[51rem]:min-h-20 @min-[51rem]:content-end @min-[51rem]:justify-start @min-[51rem]:gap-2 @min-[82rem]:flex-nowrap`}
                  >
                    {winners.length > 0 && (
                      <button
                        onClick={() => setShowWinners(true)}
                        className={`whitespace-nowrap ${buttonClass("secondary", "lg")} ${ROUND_ACTION_SIZE}`}
                      >
                        {fill(m.viewWinners, { n: String(winners.length) })}
                      </button>
                    )}

                    {hasRoundActions && (
                      <button
                        onClick={resetRound}
                        disabled={busy}
                        className={`whitespace-nowrap ${buttonClass("ghost", "lg")} ${ROUND_ACTION_SIZE}`}
                      >
                        {m.resetDraw}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Always laid out, one line tall (min-h-5) even when empty,
                  so a message coming or going (switching prizes, "Other
                  prize") never resizes the draw mode above. */}
              <div className="flex min-h-5 flex-wrap justify-center gap-x-3 gap-y-1 text-sm">
                {chosenPrize !== null && (
                  <p className="text-white/70">{chosenPrize}</p>
                )}
                {soldOutPrize && (
                  <p className="text-tint">
                    {fill(bm.soldOutHint, { name: soldOutPrize.name })}
                  </p>
                )}
                {poolEmpty && <p className="text-white/50">{m.poolEmpty}</p>}
                {noParticipants && (
                  <p className="text-white/50">{m.noParticipants}</p>
                )}
                {loadError && <p className="text-error">{loadError}</p>}
              </div>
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
          // With a catalog the free draw is "Other prize": the operator types
          // it, the draw title would be a wrong guess. Without one, the title.
          defaultPrize={prizeCatalog.prizes.length > 0 ? "" : raffleTitle}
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
          onAbsent={(i) => redrawPlace(i, "absent")}
          onDonated={(i) => redrawPlace(i, "donated")}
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

      {confirmDialog}
    </div>
  );
}
