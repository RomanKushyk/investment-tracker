import {
  WebAuthnAbortService,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import { useSyncExternalStore } from 'react';

import type { Answer } from './access';
import { createApply } from './apply';
import { botCheckSitekeyFor, environmentFor } from './environment';
import { beginGoogle } from './google';
import { type PasskeyDeps, hasPasskey } from './passkey';
import { createRelay } from './relay';
import { createSession } from './session';
import type { SignInDeps } from './sign-in';
import { carrySignedOut, throughLogout, type SignedOutCause } from './signed-out';

const environment = environmentFor(location.hostname);
const relay = createRelay({ base: environment?.relay, fetch: (input, init) => fetch(input, init) });

/** Whether this host has anything to sign in to; without one the shell offers no entry. */
export const hasAuthEnvironment = environment !== undefined;

// Only an insecure context lacks Web Locks, and no environment is keyed to one, so every call there
// is refused before it is sent: no cookie is written, and there is nothing for a lock to order.
const unlocked = { request: (_: string, call: () => unknown) => call() } as unknown as LockManager;

/** This tab's session, tokens in memory only; the portfolio shell and `/sign-in` restore it. */
export const session = createSession({ relay, locks: navigator.locks ?? unlocked });

/** The account's own passkeys, through the relay, which holds the access token they take. */
export const passkeyDeps: PasskeyDeps = {
  relay,
  account: () => session.getAccount(),
  register: (optionsJSON) => startRegistration({ optionsJSON }),
};

export const signInDeps: SignInDeps = {
  relay,
  session,
  poolName: environment?.userPoolId.split('_')[1],
  authenticate: (optionsJSON) => startAuthentication({ optionsJSON }),
  hasPasskey: () => hasPasskey(passkeyDeps),
};

/** Closes a passkey sheet or dialog still open when its step is left. */
export const cancelPasskey = () => WebAuthnAbortService.cancelCeremony();

export function useSessionStatus() {
  return useSyncExternalStore(session.subscribe, session.status);
}

export function useSessionAddress() {
  return useSyncExternalStore(session.subscribe, session.address);
}

export function useSessionUnanswered() {
  return useSyncExternalStore(session.subscribe, session.unanswered);
}

/** Whether a sign-out is running, whichever control began it. */
export function useSessionSigningOut() {
  return useSyncExternalStore(session.subscribe, session.signingOut);
}

/** Whether Google is on, once a refresh has said; until then the card shows the form alone. */
export function useGoogle() {
  return useSyncExternalStore(session.subscribe, session.google);
}

/** The authorize URL for this browser, from the relay, which keeps the flow's pair; with `sub`, a
 *  re-authentication of that account. */
export const startGoogle = (sub?: string) => beginGoogle(relay, sub);

/** Leaves the app for `url`, as a page bound for Google does. */
export const leaveFor = (url: string) => location.assign(url);

/** This tab's session storage, or none where the browser refuses it; typed to the three methods
 *  the hand-offs use, so every write is a `setItem` `/privacy`'s guard reads. */
export function tabStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined {
  try {
    return sessionStorage;
  } catch {
    return undefined;
  }
}

/** A SIGN-OUT WHILE GOOGLE IS ON LEAVES THROUGH COGNITO'S LOGOUT, the only way its session cookie
 *  is cleared, to land on `to` on the listed site. False where there is no logout, no site, or a
 *  logout that is no URL. */
export function leaveThroughLogout(
  logout: string | undefined,
  to: '/sign-in' | '/apply',
  cause?: SignedOutCause,
): boolean {
  const leaving = throughLogout(logout, environment?.site, location.origin, to);
  if (leaving === undefined) return false;
  if (leaving.carry) carrySignedOut(tabStorage(), cause);
  location.assign(leaving.url);
  return true;
}

/** The application; the relay's host is the API's, so `/applications` sits beside `/auth/*`. */
export const apply = createApply({
  base: environment?.relay,
  fetch: (input, init) => fetch(input, init),
});

/** This host's Turnstile widget, or none where no environment is keyed. */
export const botCheckSitekey = botCheckSitekeyFor(location.hostname, location.search);

/** One of the refusals `answerOf` reads, and the address the caller signed in with. A deletion's
 *  window names its last day, and whether this sign-in may cancel it (*Auth model*). */
export interface HeldAnswer {
  answer: Answer;
  email?: string;
  date?: string;
  cancellable?: boolean;
}

let held: HeldAnswer | undefined;
const hearing = new Set<() => void>();
const hear = (listener: () => void) => {
  hearing.add(listener);
  return () => void hearing.delete(listener);
};

/** Shows what the API told this caller in place of the route that asked. Memory only: the answer's
 *  own sign-out clears it and a reload forgets it, so what shows is an answer this page was given. */
export function showAnswer(next?: HeldAnswer) {
  held = next;
  for (const listener of hearing) listener();
}

export function useAnswer() {
  return useSyncExternalStore(hear, () => held);
}
