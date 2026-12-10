import type { SignInOutcome, SignInRefusal } from '../../auth/sign-in';

/** What a step can be told: a sign-in's refusals, the passkey offer's two of its own, a Google flow
 *  that came back without a sign-in, and the bot check's three. */
export type Reason =
  | SignInRefusal
  | 'notCreated'
  | 'passkeyFailed'
  | 'googleFailed'
  | 'pending'
  | 'botCheckFailed'
  | 'botCheckUnavailable';

/** Said on the new password's line, in the rule's place. */
export const ON_THE_RULE: readonly Reason[] = ['rule', 'reused'];
/** Said under a field; every other reason is said under the step's button. */
export const ON_THE_FIELD: readonly Reason[] = [
  'emailMissing',
  'emailInvalid',
  'passwordMissing',
  ...ON_THE_RULE,
];

/** Whether a press on the held session leaves the step holding none, so its widget enters: a
 *  session answers once, but one no request reached is still live. A proof that passed leaves. */
export const heldSpent = (outcome: SignInOutcome) =>
  outcome.kind === 'stale' || (outcome.kind === 'refused' && outcome.reason !== 'offline');
