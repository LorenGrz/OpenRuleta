import { siteConfig } from "@openruleta/config";
import type { ValidateOptions } from "@openruleta/core";

const m = siteConfig.form.messages;
const doc = siteConfig.form.docField;

/**
 * `validateParticipant` options of the public form, shared by the form (so an
 * empty form shows every error at once) and its API route (which must apply
 * the same rules, consent included: a direct POST without `consent: true` is
 * a 422). The CSV import of the wheel does not ask for consent.
 */
export const FORM_PARTICIPANT_RULES: ValidateOptions = {
  nameMinLength: siteConfig.form.nameMinLength,
  docField: { enabled: doc.enabled, pattern: doc.pattern },
  requireConsent: true,
  messages: {
    nameError: m.nameError,
    emailError: m.emailError,
    docError: m.docError,
    consentError: m.termsRequired,
  },
};
