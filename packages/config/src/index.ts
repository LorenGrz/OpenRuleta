/**
 * OpenRuleta — single source of branding, copy and event data.
 *
 * This is the only file you need to edit to make OpenRuleta your own.
 * Everything user-facing in both apps (`apps/form` and `apps/ruleta`) reads
 * from the `siteConfig` object exported at the bottom.
 *
 * Two things live outside this file on purpose:
 *   - Colour palette / fonts  ->  packages/ui/src/theme.css  (Tailwind v4 `@theme`)
 *   - The Google font import   ->  each app's src/app/layout.tsx (compile-time API)
 */

export type Sponsor = {
  name: string;
  /** Path under the app's `public/` dir. Omit to render a name-only card. */
  src?: string;
  /** Free-form tier label shown under the logo (e.g. "Gold"). Optional. */
  tier?: string;
};

export type Collaborator = {
  name: string;
  /** Path under the app's `public/` dir. Omit to render a name-only card. */
  src?: string;
};

export type DocFieldConfig = {
  /** When false, the form drops the field entirely and the DB column stays null. */
  enabled: boolean;
  label: string;
  hint: string;
  placeholder: string;
  /** Regex source (no slashes) the value must match when the field is enabled. */
  pattern: string;
  /** Prefix shown before the masked value, e.g. "ID ••• 123". */
  displayLabel: string;
  /** Glyphs standing in for the hidden part of the value. */
  maskGlyph: string;
};

/**
 * Landscape 1920x1080 QR poster rendered by `pnpm poster <form-url>`
 * (apps/form/scripts/poster.mjs) and projected full-screen by the wheel's
 * "Show QR" button. Logo and sponsor chips come from `assets.logo` /
 * `sponsors[]`; everything else on the poster is configured here.
 */
export type PosterConfig = {
  /** Big headline. Use `\n` for a line break. */
  title: string;
  /** Uppercase line under the headline (e.g. the event name). */
  subtitle: string;
  /** Short line under the QR code, inside the white card. */
  hint: string;
  /** Label above the sponsor chips. */
  supportLabel: string;
  /** CSS `background` value for the whole poster (colour, gradients…). */
  background: string;
  /** Dark text colour used on white surfaces (QR hint, name-only chips). */
  ink: string;
  /** Accent colour: the URL pill and the glow around the QR card. */
  accent: string;
  /** Google Fonts family name, loaded by the poster page. Default "Montserrat". */
  font?: string;
  /** Put the logo on a white card (for dark logos on a dark background). Default true. */
  logoCard?: boolean;
  /**
   * CSS background of the sponsor chips (logo and name-only). Default "#fff";
   * name-only chips write in `ink`, so keep it light.
   */
  chipBackground?: string;
};

/**
 * Winner email. Sent over SMTP when apps/ruleta has SMTP_USER / SMTP_PASS set
 * (the address is then replaced by the SMTP account, the display name kept);
 * otherwise simulated, nothing is sent. `{name}` and `{prize}`
 * are substituted in `subject` and `body`; `body` is plain text, blank lines
 * become paragraphs in the HTML preview.
 */
export type WinnerEmailConfig = {
  /** "Display Name <address>" or a bare address. */
  from: string;
  subject: string;
  body: string;
};

/** Labels for the four draw modes, keyed by mode id (see apps/ruleta draw registry). */
export type DrawModeLabels = {
  wheel: string;
  slot: string;
  grid: string;
  plinko: string;
};

/**
 * Draw-mode presentation: selector copy, mode labels and the colours the
 * slot / grid / plinko modes paint with (the wheel keeps `wheelSegmentFills`).
 */
export type DrawModesConfig = {
  /** Accessible name of the mode selector in the header. */
  selectorLabel: string;
  labels: DrawModeLabels;
  /** Colour reserved for the winning moment (grid pulse, slot name, plinko PRIZE bin). */
  winColor: string;
  /** Text drawn on top of `winColor`. */
  winInk: string;
  plinko: {
    /** Label of the single golden bin. */
    prizeLabel: string;
    /** Label of every other bin. */
    outLabel: string;
    /** Heading of the side ticker listing balls as they land. */
    tickerHeading: string;
    /** Accessible description of the canvas board. */
    boardAriaLabel: string;
    /** Peg colour. */
    pegColor: string;
    /** Ball colours, cycled per participant. */
    ballColors: string[];
    /** Initials drawn on the balls. */
    ballInk: string;
  };
};

/** One prize of the stand wheel. `weight` 0 keeps it visible but never wins. */
export type PrizeConfig = { id: string; name: string; weight: number };

/**
 * Stand prize-wheel mode: an alternative to the raffle that spins over a list
 * of prizes (no participants, no database). Limits (16 prizes, 40-character
 * names, weights 0-100) live in apps/ruleta/src/lib/prizes.ts.
 */
export type PrizeWheelConfig = {
  /** Heading above the wheel (not the raffle's editable title). */
  title: string;
  /** First-run prize list, also what "Restore defaults" brings back. Unique ids, at least 2, one weight above 0. */
  defaultPrizes: PrizeConfig[];
  /** Segment fills: [even, odd, last]. The third is used only on the last segment of an odd count. */
  segmentFills: [string, string, string];
  messages: {
    appModeLabel: string;
    raffleMode: string;
    prizeWheelMode: string;
    spin: string;
    spinning: string;
    editPrizes: string;
    resultHeading: string;
    resultClose: string;
    editorHeading: string;
    editorHint: string;
    nameLabel: string;
    weightLabel: string;
    namePlaceholder: string;
    addPrize: string;
    removePrize: string;
    /** Accessible name of a row's remove button. Placeholder: {name} (or the row number). */
    removePrizeAriaLabel: string;
    save: string;
    cancel: string;
    restoreDefaults: string;
    /** Confirm dialog of "Restore defaults" (title and button reuse `restoreDefaults`). */
    confirmRestore: string;
    /** Placeholder: {max}. */
    errorNameTooLong: string;
    errorNameRequired: string;
    /** Placeholder: {max}. */
    errorWeightInvalid: string;
    errorMinPrizes: string;
    /** Placeholder: {max}. */
    errorMaxPrizes: string;
    errorNoWeight: string;
    /** Shown when no default/stored prize can win (a misconfigured list). */
    noWinnablePrize: string;
  };
};

/** Example prize loaded by `pnpm mock:seed` into the mock store only (never Supabase). */
export type PrizeCatalogSeed = {
  name: string;
  sponsor: string | null;
  /** Units to give out, at least 1. */
  quantity: number;
  /** Path under apps/ruleta/public, or null. */
  logoUrl: string | null;
};

/**
 * Raffle prize catalog: prizes with quantities, stored in the database
 * (`public.prizes`) and edited from the wheel's "Prizes" menu item. Limits
 * (80-character names and sponsors, quantity 1-10,000, logo path under
 * `public/`) live in apps/ruleta/src/lib/prizeCatalog.ts. Not the stand
 * prize wheel ({@link PrizeWheelConfig}).
 */
export type PrizeCatalogConfig = {
  /** Fictitious prizes for `pnpm mock:seed`; a fresh store starts empty. */
  exampleSeed: PrizeCatalogSeed[];
  messages: {
    /** Header menu item that opens the catalog. */
    menuItem: string;
    heading: string;
    /** Shown when the catalog has no prizes. */
    empty: string;
    /** Units left out of the total. Placeholders: {remaining}, {quantity}. */
    remaining: string;
    /** Shown instead of `remaining` when nothing is left. Placeholder: {quantity}. */
    soldOut: string;
    nameLabel: string;
    namePlaceholder: string;
    sponsorLabel: string;
    sponsorPlaceholder: string;
    quantityLabel: string;
    logoLabel: string;
    /** Logo picker tile that clears the logo. */
    logoNone: string;
    /** Logo picker with no images in the wheel's public/logos/. */
    logoEmpty: string;
    logoLoadFailed: string;
    /** Opens the empty form. */
    addPrize: string;
    addHeading: string;
    /** Placeholder: {name}. */
    editHeading: string;
    edit: string;
    delete: string;
    deleting: string;
    /** Accessible name of a row action. Placeholders: {action}, {name}. */
    rowActionAriaLabel: string;
    create: string;
    save: string;
    saving: string;
    cancel: string;
    close: string;
    /** Confirm dialog before deleting (title and button reuse `delete`). Placeholder: {name}. */
    confirmDelete: string;
    /** Client-side validation. */
    errorNameRequired: string;
    /** Placeholder: {max}. */
    errorNameTooLong: string;
    /** Placeholder: {max}. */
    errorSponsorTooLong: string;
    /** Placeholder: {max}. */
    errorQuantityInvalid: string;
    /** Placeholder: {n} (units already given out). */
    errorQuantityBelowDelivered: string;
    /** Placeholder: {max}. */
    errorLogoInvalid: string;
    /** Client transport errors. */
    loadFailed: string;
    saveFailed: string;
    deleteFailed: string;
    /** Route-handler error bodies (/api/prizes, /api/winners/batch). */
    routeInvalidBody: string;
    routeInvalidId: string;
    routeNotFound: string;
    routeHasWinners: string;
    routeQuantityBelowDelivered: string;
    routeListFailed: string;
    routeSaveFailed: string;
    routeDeleteFailed: string;
    routeParticipantNotFound: string;
    routeOutOfStock: string;
    routeAlreadyWon: string;
    routeAssignFailed: string;
    /** GET /api/logos could not read public/logos/. */
    routeLogosFailed: string;
  };
};

/**
 * Batch draw: with prizes in the catalog ({@link PrizeCatalogConfig}), the
 * operator picks a prize and N, spins once and confirms the N winners
 * together. With an empty catalog none of this shows.
 */
export type BatchDrawConfig = {
  messages: {
    /** Accessible name of the prize selector in the draw bar. */
    prizeLabel: string;
    /** Selector option that keeps the single-winner, free-text-prize draw. */
    freeOption: string;
    /** Selector option of a prize. Placeholders: {name}, {left}. */
    prizeOption: string;
    /** Option of a prize with nothing left (disabled). Placeholder: {name}. */
    soldOutOption: string;
    /**
     * Under the draw bar while the chosen prize has nothing left (it stays
     * chosen and Spin is off until another prize is picked). Placeholder: {name}.
     */
    soldOutHint: string;
    /** Label of the N input (also names its − / + buttons). */
    countLabel: string;
    /**
     * Visible label of the N input, with the units left of the chosen prize
     * (the selector shows only the prize name). Placeholder: {left}.
     */
    countLeftLabel: string;
    /**
     * Under the draw bar while a catalog prize with units left is chosen: its
     * whole name, which the selector may cut. Placeholder: {name}.
     */
    chosenPrize: string;
    /**
     * Heading of the winners rail beside the wheel, slot and grid while a
     * multi-winner draw shows its winners one by one. Placeholders: {n}
     * (shown so far), {total}.
     */
    railHeading: string;
    /** Spin button while a multi-winner draw animates: jump to the result. */
    skip: string;
    /** Reveal heading. Placeholders: {prize}, {n}. */
    revealHeading: string;
    /** Reveal heading when only one winner was drawn. Placeholder: {prize}. */
    revealHeadingOne: string;
    /** Accessible name of a card. Placeholders: {n} (place), {total}. */
    cardAriaLabel: string;
    /** Card button: the winner is absent, draw someone else for that place. */
    absentRedraw: string;
    /** Accessible name of that button. Placeholder: {name}. */
    absentRedrawAriaLabel: string;
    /**
     * Card button: the winner gives the prize away. Draws someone else for
     * that place; the donor stays in the draw for the next prizes.
     */
    donatedRedraw: string;
    /** Accessible name of that button. Placeholder: {name}. */
    donatedRedrawAriaLabel: string;
    /** A redrawn place with nobody left to draw (the rest can still be confirmed). */
    emptySlot: string;
    confirmAll: string;
    confirming: string;
    /** Discards the batch: nobody wins, no unit is given out. */
    cancel: string;
    /** Confirm errors (the modal stays open). */
    errorOutOfStock: string;
    errorAlreadyWon: string;
    errorConfirmFailed: string;
  };
};

export type SiteConfig = {
  /** Product / event name. */
  name: string;
  /** Kebab-case id. Namespaces this deployment's localStorage keys. */
  slug: string;
  /** `<html lang>` value for both apps. */
  lang: string;
  /** BCP-47 locale for date/number formatting in the wheel app. */
  locale: string;

  assets: {
    /** Header wordmark, both apps. */
    logo: string;
    /** Small mark in the centre of the wheel (ruleta only). */
    wheelLogo: string;
    /** Full-screen image the ruleta projects behind "Show QR". */
    poster: string;
  };

  /** Generated QR poster — see {@link PosterConfig}. */
  poster: PosterConfig;

  form: {
    meta: {
      title: string;
      description: string;
      ogTitle: string;
      ogDescription: string;
    };
    /** Minimum length for the name field. */
    nameMinLength: number;
    docField: DocFieldConfig;
    messages: {
      sponsorsLabel: string;
      collaboratorsLabel: string;
      privacyNote: string;
      heading: string;
      subtitle: string;
      logoAlt: string;
      nameLabel: string;
      namePlaceholder: string;
      emailLabel: string;
      emailPlaceholder: string;
      honeypotLabel: string;
      consent: string;
      termsRequired: string;
      submit: string;
      submitting: string;
      successHeading: string;
      ticketLabel: string;
      statusLabel: string;
      statusValue: string;
      deviceNote: string;
      /** Validation errors. */
      nameError: string;
      emailError: string;
      docError: string;
      /** Client transport errors. */
      offline: string;
      genericError: string;
      /** Server (route handler) errors. */
      invalidJson: string;
      invalidData: string;
      serverMisconfigured: string;
      saveFailed: string;
      duplicate: string;
    };
  };

  ruleta: {
    meta: { title: string; description: string };
    /** First-run value of the editable title above the wheel. */
    defaultTitle: string;
    /** Full turns before landing on the winning segment. */
    wheelSpins: number;
    /** Spin animation length in ms (kept in sync with the CSS transition). */
    wheelDurationMs: number;
    /** Confetti burst colours on the winner modal. */
    confettiColors: string[];
    /** Alternating fill for the wheel segments: [even, odd]. */
    wheelSegmentFills: [string, string];
    /** Solid colour of the wheel rim / single-entry disc. */
    wheelRimColor: string;
    /** Draw modes (wheel, slot, grid, plinko) — see {@link DrawModesConfig}. */
    drawModes: DrawModesConfig;
    /** Stand prize wheel (the "Wheel" app mode) — see {@link PrizeWheelConfig}. */
    prizeWheel: PrizeWheelConfig;
    /** Raffle prize catalog with quantities — see {@link PrizeCatalogConfig}. */
    prizeCatalog: PrizeCatalogConfig;
    /** Batch draw of N winners of one catalog prize — see {@link BatchDrawConfig}. */
    batchDraw: BatchDrawConfig;
    csv: {
      filenamePrefix: string;
      /** Winners CSV columns: [name, email, document, prize, sponsor, won_at]. */
      headers: [string, string, string, string, string, string];
      /** Filename prefix for the "export all participants" CSV. */
      participantsFilenamePrefix: string;
      /** Columns for the "export all participants" CSV (incl. winners). */
      participantsHeaders: [string, string, string, string, string, string];
      /** Columns of the downloadable import template: [name, email, document]. */
      importHeaders: [string, string, string];
      /** Filename of the downloadable import template. */
      importTemplateFilename: string;
      /** Obviously fictitious example rows of the import template. */
      importTemplateRows: [string, string, string][];
      /**
       * Accepted header names per field when importing (case-insensitive,
       * accents ignored). Include the canonical name itself.
       */
      importAliases: {
        name: string[];
        email: string[];
        document: string[];
      };
    };
    /**
     * "Winners" modal grouped by catalog prize. Only used once a winner has a
     * catalog prize; otherwise the modal is the plain list.
     */
    winnersByPrize: {
      /** Group heading. Placeholders: {name}, {delivered}, {quantity}. */
      groupHeading: string;
      /**
       * One line, after the winners, listing the catalog prizes nobody has
       * won yet (comma-separated). Placeholder: {names}.
       */
      notDrawnYet: string;
      /** Heading of the winners with a free-text prize. Placeholder: {n}. */
      uncatalogedHeading: string;
    };
    /** Winner email — see {@link WinnerEmailConfig}. */
    email: WinnerEmailConfig;
    messages: {
      sponsorsLabel: string;
      collaboratorsLabel: string;
      privateBadge: string;
      showQr: string;
      posterAlt: string;
      close: string;
      muteSound: string;
      unmuteSound: string;
      /** Header hamburger menu. */
      menu: string;
      menuOpen: string;
      menuClose: string;
      exportParticipantsCsv: string;
      importCsv: string;
      titleAriaLabel: string;
      editTitle: string;
      spin: string;
      spinning: string;
      viewWinners: string;
      resetDraw: string;
      poolEmpty: string;
      noParticipants: string;
      participantsHeading: string;
      inPlay: string;
      refresh: string;
      refreshing: string;
      deleteAll: string;
      deletingAll: string;
      searchPlaceholder: string;
      lastUpdated: string;
      noResults: string;
      wonTag: string;
      skippedTag: string;
      newTag: string;
      deleteEntry: string;
      /** Accessible name of a participant's delete button. Placeholder: {name}. */
      deleteEntryAriaLabel: string;
      winnerHeading: string;
      prizeLabel: string;
      prizePlaceholder: string;
      confirmWinner: string;
      saving: string;
      spinAgain: string;
      /** Closes the winner modal without confirming; the person stays in the pool. */
      cancelDraw: string;
      winnersHeading: string;
      exportCsv: string;
      noWinners: string;
      addPrize: string;
      undoWinner: string;
      /** Accessible name of a winner's undo button. Placeholder: {name}. */
      undoWinnerAriaLabel: string;
      editPrizePrompt: string;
      /**
       * The wheel's confirm dialog (`ConfirmDialog`); {name} / {n} / {word}
       * are substituted. Titles and confirm buttons reuse `deleteEntry`,
       * `deleteAll`, `resetDraw` and `undoWinner`.
       */
      confirmCancel: string;
      confirmDelete: string;
      confirmDeleteAll: string;
      /** Word to type before "Delete all participants" is enabled. */
      deleteAllConfirmWord: string;
      /** Label of that input. Placeholder: {word}. */
      deleteAllConfirmLabel: string;
      /** Reset with one winner; `confirmResetWithWinners` is the plural ({n}). */
      confirmResetWithWinnersOne: string;
      confirmResetWithWinners: string;
      confirmReset: string;
      /** Before undoing a win of a catalog prize (its unit goes back). Placeholder: {name}. */
      confirmUndo: string;
      /** Before undoing a win with a free-text prize (or none). Placeholder: {name}. */
      confirmUndoFree: string;
      /** Load / write errors surfaced under the wheel. */
      loadFailed: string;
      confirmFailed: string;
      reloadFailed: string;
      prizeFailed: string;
      undoFailed: string;
      deleteFailed: string;
      deleteAllFailed: string;
      resetFailed: string;
      /** Route-handler error bodies. */
      listFailed: string;
      missingId: string;
      notFound: string;
      deleteRouteFailed: string;
      markFailed: string;
      prizeRouteFailed: string;
      undoRouteFailed: string;
      resetRouteFailed: string;
      /** Winner email (simulated). {name} / {time} / {action} are substituted. */
      notifyByEmail: string;
      notifyAriaLabel: string;
      resendEmail: string;
      notifiedBadge: string;
      winnerConfirmed: string;
      done: string;
      emailPreviewHeading: string;
      emailTo: string;
      emailFrom: string;
      emailSubject: string;
      emailBody: string;
      emailMessageId: string;
      emailSending: string;
      emailSent: string;
      /** Status once a real (SMTP) send succeeded. */
      emailDelivered: string;
      emailSimulatedNote: string;
      notifyFailed: string;
      retry: string;
      /** − / + of a number input. Placeholder: {label} (the field). */
      stepperDecrease: string;
      stepperIncrease: string;
      /** Notify route-handler error bodies. */
      notifyNotWinner: string;
      notifyNoPrize: string;
      notifyInvalidId: string;
      notifyRouteFailed: string;
      /** CSV import modal. {n} / {line} / {reason} / {columns} are substituted. */
      importHeading: string;
      importFileLabel: string;
      /** The file button before a file is picked (then it shows the file name). */
      importChooseFile: string;
      importFileHint: string;
      importDownloadTemplate: string;
      importReading: string;
      importReadFailed: string;
      importFileTooLarge: string;
      importTooManyRows: string;
      importMissingColumns: string;
      importValidCount: string;
      importDuplicatesCount: string;
      importInvalidCount: string;
      importNothingToImport: string;
      importErrorLine: string;
      importMoreErrors: string;
      importButton: string;
      importing: string;
      /** The main button once the import is done. */
      importClose: string;
      importDone: string;
      importFailed: string;
      /** Import route-handler error bodies. */
      importInvalidBody: string;
      importRouteTooMany: string;
      importRouteFailed: string;
      importUnsupportedType: string;
    };
  };

  sponsors: Sponsor[];
  collaborators: Collaborator[];
};

/** Identity helper — keeps editing type-checked without importing types by hand. */
export function defineSiteConfig(config: SiteConfig): SiteConfig {
  return config;
}

export const siteConfig = defineSiteConfig({
  name: "OpenRuleta",
  slug: "openruleta",
  lang: "en",
  locale: "en-US",

  assets: {
    logo: "/logo.svg",
    wheelLogo: "/logos/wheel-logo.svg",
    poster: "/poster.svg",
  },

  poster: {
    title: "SCAN THE QR\nTO ENTER",
    subtitle: "OpenRuleta",
    hint: "Point your phone camera at it",
    supportLabel: "WITH SUPPORT FROM",
    background:
      "radial-gradient(1100px 640px at 25% -10%, rgba(255,255,255,.16), transparent 60%), linear-gradient(160deg, #2563eb 0%, #1e3a8a 100%)",
    ink: "#0b3b73",
    accent: "rgba(255,255,255,.14)",
    font: "Montserrat",
    logoCard: true,
    chipBackground: "#fff",
  },

  form: {
    meta: {
      title: "OpenRuleta — Raffle sign-up",
      description:
        "Enter your details for a chance to win. Powered by OpenRuleta.",
      ogTitle: "Join the raffle",
      ogDescription: "Enter your details for a chance to win.",
    },
    nameMinLength: 2,
    docField: {
      enabled: true,
      label: "ID number",
      hint: "Your full ID or passport number. Dots, spaces and dashes are ignored.",
      placeholder: "e.g. 30.123.456",
      pattern: "^[0-9A-Z]{6,20}$",
      displayLabel: "ID",
      maskGlyph: "•••",
    },
    messages: {
      sponsorsLabel: "Sponsors",
      collaboratorsLabel: "Collaborators",
      privacyNote:
        "We store your name, email and full ID number only to run this raffle, verify and contact the winner. They are deleted after the event.",
      heading: "Join the raffle",
      subtitle: "Enter your details below for a chance to win.",
      logoAlt: "OpenRuleta",
      nameLabel: "Full name",
      namePlaceholder: "e.g. Alex Doe",
      emailLabel: "Email",
      emailPlaceholder: "alex@example.com",
      honeypotLabel: "Do not fill this in",
      consent: "I agree to enter this raffle and to the use of my data for it.",
      termsRequired: "You need to accept the terms to enter.",
      submit: "Enter",
      submitting: "Sending…",
      successHeading: "You're in!",
      ticketLabel: "Raffle ticket",
      statusLabel: "Status",
      statusValue: "CONFIRMED",
      deviceNote: "This device has already entered once. One entry per person.",
      nameError: "Please enter your name.",
      emailError: "Please enter a valid email address.",
      docError: "Enter your full ID number (6 to 20 letters or digits).",
      offline: "You appear to be offline. Check your connection.",
      genericError: "Could not submit the form.",
      invalidJson: "Invalid JSON.",
      invalidData: "Invalid data.",
      serverMisconfigured:
        "Server configuration incomplete (Supabase): missing environment variables.",
      saveFailed: "Could not save. Please try again.",
      duplicate: "That email is already entered.",
    },
  },

  ruleta: {
    meta: {
      title: "Winner wheel — OpenRuleta",
      description: "Local winner-picker wheel for the OpenRuleta raffle.",
    },
    defaultTitle: "Raffle draw",
    wheelSpins: 6,
    wheelDurationMs: 4600,
    confettiColors: ["#0059b5", "#ffffff", "#abc7ff"],
    wheelSegmentFills: ["#0a63c4", "#00306b"],
    wheelRimColor: "#003e7e",
    drawModes: {
      selectorLabel: "Draw mode",
      labels: {
        wheel: "Wheel",
        slot: "Slot",
        grid: "Grid",
        plinko: "Plinko",
      },
      winColor: "#f5b82e",
      winInk: "#1a1200",
      plinko: {
        prizeLabel: "PRIZE",
        outLabel: "out",
        tickerHeading: "Landing",
        boardAriaLabel:
          "Plinko board: every participant drops as a ball, one lands in the prize bin.",
        pegColor: "#9fb8e6",
        ballColors: ["#0a63c4", "#3b82f6", "#00306b", "#60a5fa", "#1e40af"],
        ballInk: "#ffffff",
      },
    },
    prizeWheel: {
      title: "Spin for a prize",
      defaultPrizes: [
        { id: "prize-sticker", name: "Sticker pack", weight: 30 },
        { id: "prize-coffee", name: "Free coffee", weight: 25 },
        { id: "prize-retry", name: "Try again", weight: 20 },
        { id: "prize-tote", name: "Tote bag", weight: 15 },
        { id: "prize-shirt", name: "T-shirt", weight: 8 },
        { id: "prize-grand", name: "Grand prize", weight: 2 },
      ],
      segmentFills: ["#0a63c4", "#00306b", "#117a8b"],
      messages: {
        appModeLabel: "Mode",
        raffleMode: "Raffle",
        prizeWheelMode: "Prize wheel",
        spin: "Spin",
        spinning: "Spinning…",
        editPrizes: "Edit prizes",
        resultHeading: "You got",
        resultClose: "Done",
        editorHeading: "Prizes",
        editorHint:
          "Weight 0-100: a higher weight comes up more often, 0 keeps the prize on the wheel but it never wins.",
        nameLabel: "Prize",
        weightLabel: "Weight",
        namePlaceholder: "Prize name",
        addPrize: "Add prize",
        removePrize: "Remove prize",
        removePrizeAriaLabel: "Remove prize: {name}",
        save: "Save",
        cancel: "Cancel",
        restoreDefaults: "Restore defaults",
        confirmRestore:
          "Restore the default prizes? Your changes will be lost.",
        errorNameTooLong: "Name must be {max} characters or fewer.",
        errorNameRequired: "Name is required.",
        errorWeightInvalid: "Weight must be a whole number from 0 to {max}.",
        errorMinPrizes: "Add at least 2 prizes.",
        errorMaxPrizes: "No more than {max} prizes.",
        errorNoWeight: "At least one prize needs a weight above 0.",
        noWinnablePrize:
          "No prize can win: give at least one prize a weight above 0.",
      },
    },
    prizeCatalog: {
      // Fictitious, for the mock store only. Logos are the template placeholders.
      exampleSeed: [
        {
          name: "Mug",
          sponsor: "Placeholder Co",
          quantity: 6,
          logoUrl: "/logos/placeholder-a.svg",
        },
        { name: "Sticker kit", sponsor: null, quantity: 10, logoUrl: null },
        {
          name: "Tech book",
          sponsor: "Example Labs",
          quantity: 3,
          logoUrl: "/logos/placeholder-b.svg",
        },
      ],
      messages: {
        menuItem: "Prizes",
        heading: "Prizes",
        empty: "No prizes yet. Add the first one to draw by prize.",
        remaining: "{remaining} of {quantity} left",
        soldOut: "All {quantity} given out",
        nameLabel: "Prize",
        namePlaceholder: "e.g. Mug",
        sponsorLabel: "Sponsor (optional)",
        sponsorPlaceholder: "e.g. Placeholder Co",
        quantityLabel: "Quantity",
        logoLabel: "Logo (optional)",
        logoNone: "No logo",
        logoEmpty: "Add images to apps/ruleta/public/logos to pick them here.",
        logoLoadFailed: "Could not load the logos.",
        addPrize: "Add prize",
        addHeading: "New prize",
        editHeading: "Edit {name}",
        edit: "Edit",
        delete: "Delete",
        deleting: "Deleting…",
        rowActionAriaLabel: "{action}: {name}",
        create: "Add prize",
        save: "Save changes",
        saving: "Saving…",
        cancel: "Cancel",
        close: "Close",
        confirmDelete: "Delete the prize {name}?",
        errorNameRequired: "Name is required.",
        errorNameTooLong: "Name must be {max} characters or fewer.",
        errorSponsorTooLong: "Sponsor must be {max} characters or fewer.",
        errorQuantityInvalid:
          "Quantity must be a whole number from 1 to {max}.",
        errorQuantityBelowDelivered:
          "{n} already given out: the quantity cannot be lower.",
        errorLogoInvalid:
          "Use a path that starts with /, up to {max} characters, with no spaces.",
        loadFailed: "Could not load the prizes.",
        saveFailed: "Could not save the prize. Try again.",
        deleteFailed: "Could not delete the prize. Try again.",
        routeInvalidBody: "Invalid prize data.",
        routeInvalidId: "Invalid id.",
        routeNotFound: "Prize not found.",
        routeHasWinners:
          "This prize already has winners. Undo them before deleting it.",
        routeQuantityBelowDelivered:
          "The quantity cannot be lower than the units already given out.",
        routeListFailed: "Could not read the prizes.",
        routeSaveFailed: "Could not save the prize.",
        routeDeleteFailed: "Could not delete the prize.",
        routeParticipantNotFound: "A participant in the draw no longer exists.",
        routeOutOfStock:
          "Not enough units of this prize left. Draw again with what remains.",
        routeAlreadyWon: "Someone in the draw has already won. Draw again.",
        routeAssignFailed: "Could not confirm the winners.",
        routeLogosFailed: "Could not read the logos folder.",
      },
    },
    batchDraw: {
      messages: {
        prizeLabel: "Prize to draw",
        freeOption: "Other prize",
        prizeOption: "{name} ({left} left)",
        soldOutOption: "{name} (none left)",
        soldOutHint:
          "{name} has none left. Pick another prize to keep drawing.",
        countLabel: "Winners",
        countLeftLabel: "Winners · {left} left",
        chosenPrize: "Drawing: {name}",
        railHeading: "Winners {n}/{total}",
        skip: "Skip",
        revealHeading: "{prize}: {n} winners",
        revealHeadingOne: "{prize}: 1 winner",
        cardAriaLabel: "Winner {n} of {total}",
        absentRedraw: "Redraw",
        absentRedrawAriaLabel: "Redraw: {name} is absent",
        donatedRedraw: "Donated",
        donatedRedrawAriaLabel:
          "Redraw: {name} gave the prize away and stays in the draw",
        emptySlot: "Nobody left to draw.",
        confirmAll: "Confirm all",
        confirming: "Confirming…",
        cancel: "Cancel draw",
        errorOutOfStock: "Not enough units left. Cancel and draw again.",
        errorAlreadyWon: "Someone here has already won. Cancel and draw again.",
        errorConfirmFailed: "Could not confirm the winners. Try again.",
      },
    },
    csv: {
      filenamePrefix: "winners",
      headers: ["name", "email", "document", "prize", "sponsor", "won_at"],
      participantsFilenamePrefix: "participants",
      participantsHeaders: [
        "name",
        "email",
        "document",
        "created_at",
        "won_at",
        "prize",
      ],
      importHeaders: ["name", "email", "document"],
      importTemplateFilename: "participants-import-template.csv",
      importTemplateRows: [
        ["Alex Example", "alex.example@example.com", "30123456"],
        ["Sam Sample", "sam.sample@example.com", "AB1234567"],
      ],
      importAliases: {
        name: ["name", "full name", "nombre", "nombre completo"],
        email: ["email", "e-mail", "mail", "correo", "correo electronico"],
        document: ["document", "documento", "dni", "id", "id number", "cedula"],
      },
    },
    winnersByPrize: {
      groupHeading: "{name} · {delivered}/{quantity}",
      notDrawnYet: "Not drawn yet: {names}",
      uncatalogedHeading: "Other winners · {n}",
    },
    email: {
      from: "OpenRuleta <no-reply@example.com>",
      subject: "You won {prize}!",
      body: "Hi {name},\n\nCongratulations! You won the prize {prize} in the OpenRuleta raffle draw.\n\nWe will contact you soon with the details to collect it.\n\nThe OpenRuleta team",
    },
    messages: {
      sponsorsLabel: "Sponsors",
      collaboratorsLabel: "Collaborators",
      privateBadge: "Private view",
      showQr: "Show QR",
      posterAlt: "Scan the QR code to enter the raffle",
      close: "Close (Esc)",
      muteSound: "Mute wheel",
      unmuteSound: "Unmute wheel",
      menu: "Menu",
      menuOpen: "Open menu",
      menuClose: "Close menu",
      exportParticipantsCsv: "Export participants CSV",
      importCsv: "Import CSV",
      titleAriaLabel: "Draw title",
      editTitle: "Edit title",
      spin: "Spin",
      spinning: "Spinning…",
      viewWinners: "View winners ({n})",
      resetDraw: "Reset draw",
      poolEmpty: "Nobody left in the pool.",
      noParticipants: "No participants yet. Share the form.",
      participantsHeading: "Participants ({n})",
      inPlay: "{n} in play",
      refresh: "Refresh participants",
      refreshing: "Refreshing…",
      deleteAll: "Delete all participants",
      deletingAll: "Deleting…",
      searchPlaceholder: "Search participant…",
      lastUpdated: "Last updated {time}",
      noResults: "No matches for that search.",
      wonTag: "won",
      skippedTag: "out",
      newTag: "New",
      deleteEntry: "Remove from database",
      deleteEntryAriaLabel: "Remove from database: {name}",
      winnerHeading: "Winner",
      prizeLabel: "Prize (optional)",
      prizePlaceholder: "e.g. Gift card, book, T-shirt…",
      confirmWinner: "Confirm winner",
      saving: "Saving…",
      spinAgain: "Skip and spin again",
      cancelDraw: "Cancel draw",
      winnersHeading: "Winners ({n})",
      exportCsv: "Export CSV",
      noWinners: "No winners yet.",
      addPrize: "Add prize",
      undoWinner: "Undo win",
      undoWinnerAriaLabel: "Undo win: {name}",
      editPrizePrompt: "Prize for {name}:",
      confirmCancel: "Cancel",
      confirmDelete: "Remove {name} from the database? This cannot be undone.",
      confirmDeleteAll:
        "You are about to delete all {n} participants. This cannot be undone.",
      deleteAllConfirmWord: "DELETE",
      deleteAllConfirmLabel: "Type {word} to confirm",
      confirmResetWithWinnersOne:
        "This puts 1 winner back in the pool. Are you sure?",
      confirmResetWithWinners:
        "This puts {n} winners back in the pool. Are you sure?",
      confirmReset: "Reset the draw?",
      confirmUndo:
        "Put {name} back in the pool? Their prize is given back to the list.",
      confirmUndoFree: "Put {name} back in the pool?",
      loadFailed: "Could not load the list.",
      confirmFailed: "Could not confirm the winner. Try again.",
      reloadFailed:
        "Winner confirmed, but the list could not refresh. Refresh manually.",
      prizeFailed: "Could not save the prize.",
      undoFailed: "Could not undo.",
      deleteFailed: "Could not remove the participant.",
      deleteAllFailed: "Could not remove the participants.",
      resetFailed: "Could not reset.",
      listFailed: "Could not read the list from Supabase.",
      missingId: "Missing id.",
      notFound: "Participant not found.",
      deleteRouteFailed: "Could not delete.",
      markFailed: "Could not confirm.",
      prizeRouteFailed: "Could not save the prize.",
      undoRouteFailed: "Could not undo.",
      resetRouteFailed: "Could not reset.",
      notifyByEmail: "Notify by email",
      notifyAriaLabel: "{action}: {name}",
      resendEmail: "Resend email",
      notifiedBadge: "Notified {time}",
      winnerConfirmed: "Winner confirmed",
      done: "Done",
      emailPreviewHeading: "Winner email",
      emailTo: "To",
      emailFrom: "From",
      emailSubject: "Subject",
      emailBody: "Body",
      emailMessageId: "Message ID",
      emailSending: "Sending…",
      emailSent: "Sent (simulated)",
      emailDelivered: "Email sent",
      emailSimulatedNote: "Simulation: nothing was sent.",
      notifyFailed: "Could not send the email. Try again.",
      retry: "Try again",
      stepperDecrease: "Decrease {label}",
      stepperIncrease: "Increase {label}",
      notifyNotWinner: "This participant has not won.",
      notifyNoPrize: "Assign a prize before notifying the winner.",
      notifyInvalidId: "Invalid id.",
      notifyRouteFailed: "Could not send the email.",
      importHeading: "Import participants from CSV",
      importFileLabel: "CSV file (max. 5 MB)",
      importChooseFile: "Choose a CSV file",
      importFileHint:
        "Columns: name, email and document. Emails already registered are skipped.",
      importDownloadTemplate: "Download template",
      importReading: "Reading file…",
      importReadFailed: "Could not read the file.",
      importFileTooLarge: "The file is larger than 5 MB.",
      importTooManyRows: "Too many rows: at most {n} can be imported at once.",
      importMissingColumns: "Missing columns: {columns}.",
      importValidCount: "{n} valid",
      importDuplicatesCount: "{n} repeated in the file",
      importInvalidCount: "{n} with errors",
      importNothingToImport: "There are no valid rows to import.",
      importErrorLine: "Line {line}: {reason}",
      importMoreErrors: "…and {n} more",
      importButton: "Import {n}",
      importing: "Importing…",
      importClose: "Close",
      importDone:
        "Done: {inserted} imported, {duplicates} already existed, {invalid} rejected.",
      importFailed:
        "The import failed, but some rows may already have been imported. Try again: rows already imported are skipped, so retrying is safe.",
      importInvalidBody: "Invalid request.",
      importRouteTooMany: "Too many rows (max. {n}).",
      importRouteFailed: "Could not import the participants.",
      importUnsupportedType: "Unsupported content type.",
    },
  },

  sponsors: [
    { name: "Placeholder Co", src: "/logos/placeholder-a.svg", tier: "Gold" },
    { name: "Example Labs", src: "/logos/placeholder-b.svg", tier: "Gold" },
    { name: "Acme Corp", tier: "Silver" },
    { name: "Globex", tier: "Silver" },
    { name: "Initech", tier: "Silver" },
    { name: "Umbrella", tier: "Silver" },
  ],
  collaborators: [
    { name: "Placeholder Co", src: "/logos/placeholder-a.svg" },
    { name: "Example Labs", src: "/logos/placeholder-b.svg" },
    { name: "Community Group A" },
    { name: "Community Group B" },
    { name: "Jane Contributor" },
    { name: "John Contributor" },
    { name: "Local Meetup" },
    { name: "Student Chapter" },
  ],
});
