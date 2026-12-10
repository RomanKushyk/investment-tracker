// @vitest-environment jsdom
// `/sign-in` with the bot check and the sign-in calls stubbed: the widget's events are driven by
// hand, so each case is a step's answer to one of them.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RouterProvider } from '../../__fixtures__/router';
import { recordExits } from '../../__fixtures__/exits';
import { carrySignedOut, signedOutBy } from '../../auth/signed-out';

import type { SignInDeps, SignInOutcome } from '../../auth/sign-in';
import { uk } from '../../i18n/messages';
import type { BotCheckProps } from './BotCheck';

const hold = vi.hoisted(() => ({
  /** The widget on screen now; each step renders its own. */
  props: undefined as BotCheckProps | undefined,
  address: vi.fn(),
  password: vi.fn(),
  newPassword: vi.fn(),
  /** The OS passkey sheet, which `signInDeps.authenticate` opens. */
  sheet: vi.fn(),
  /** This tab's session storage, as `tabStorage` hands it. */
  tab: undefined as Storage | undefined,
}));
vi.mock('../../auth/app', () => ({
  botCheckSitekey: 'site-key',
  cancelPasskey: vi.fn(),
  passkeyDeps: {},
  session: { restore: vi.fn(async () => {}) },
  signInDeps: { authenticate: hold.sheet },
  startGoogle: vi.fn(),
  tabStorage: () => hold.tab,
  useGoogle: () => false,
  useSessionStatus: () => 'signedOut',
}));
vi.mock('../../auth/sign-in', () => ({
  signInWithAddress: hold.address,
  signInWithPassword: hold.password,
  setNewPassword: hold.newPassword,
}));
vi.mock('./BotCheck', () => ({
  BotCheck: (props: BotCheckProps) => {
    hold.props = props;
    return <div data-testid="bot-check" />;
  },
}));
vi.mock('../../app/SignedOutShell', () => ({
  SignedOutShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('./useSelfXssWarning', () => ({ useSelfXssWarning: () => {} }));

const { SignIn } = await import('./SignIn');

const EMAIL = 'someone@example.com';
const HELD = { session: 'held-session', userId: 'user-id' };
/** The copy, character for character. */
const PENDING = 'Перевірка безпеки ще триває. Спробуйте ще раз за мить.';
const EXPIRED = 'Час на встановлення пароля минув. Введіть тимчасовий пароль ще раз.';

/** `/sign-in` as the page's first location, or, `after` another, as a visit from within the app. */
function mount(after?: string) {
  const router = createMemoryRouter(
    [
      { path: '/sign-in', element: <SignIn /> },
      { path: '/', element: <p>home</p> },
      { path: '/allocation', element: <p>allocation</p> },
    ],
    { initialEntries: after === undefined ? ['/sign-in'] : [after, '/sign-in'] },
  );
  render(<RouterProvider router={router} />);
}

const widget = () => {
  if (!hold.props) throw new Error('no bot check is on screen');
  return hold.props;
};
const emit = (fire: (props: BotCheckProps) => void) => act(async () => fire(widget()));
const button = (name: RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: RegExp) => act(async () => void button(name).click());
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const alerts = () => screen.queryAllByRole('alert').map((alert) => alert.textContent);
const tokensOf = (fn: typeof hold.address, at: number) => fn.mock.calls.map((call) => call[at]);

const CONTINUE = new RegExp(`${uk.auth.signIn.continue}|${uk.auth.signIn.checking}`);
const SIGN_IN = new RegExp(`^(${uk.auth.password.submit}|${uk.auth.password.busy})$`);
const RETRY = new RegExp(uk.auth.retry);

/** The address step, its widget passed, answered by the password step. */
async function toThePassword() {
  hold.address.mockResolvedValueOnce({ kind: 'password', email: EMAIL } satisfies SignInOutcome);
  mount();
  type(uk.auth.email, EMAIL);
  await emit((w) => w.onToken('address-token'));
  await press(CONTINUE);
}

beforeEach(() => {
  hold.props = undefined;
  hold.address.mockReset();
  hold.password.mockReset();
  hold.newPassword.mockReset();
  hold.sheet.mockReset();
  hold.tab = undefined;
});
afterEach(cleanup);

// The fact a sign-out through Cognito's logout carries in this tab is said only by the logout's own
// landing, a load of the page; «Увійти» on a page the logout left is a plain visit.
describe("the line a sign-out through Cognito's logout carries", () => {
  beforeEach(() => {
    hold.tab = window.sessionStorage;
    hold.tab.clear();
    carrySignedOut(hold.tab);
  });
  // The note writes its line once its live region has settled, a tenth of a second in.
  const settled = () => act(() => new Promise((settle) => setTimeout(settle, 200)));

  it("is said where the logout lands, the page's first location", async () => {
    mount();
    await settled();
    expect(screen.queryByText(uk.auth.signedOut)).not.toBeNull();
  });

  it('is not said on a visit from within the app, and is forgotten there', async () => {
    mount('/allocation');
    await settled();
    expect(screen.queryByText(uk.auth.signedOut)).toBeNull();
    expect(hold.tab?.length, 'the visit kept the fact').toBe(0);
  });
});

// AN ENDED SESSION THAT DROPPED UNSAVED WORK says so, once: a reload hands back the entry's state,
// which the arrival has used up.
describe('the line a session that ended under unsaved work says', () => {
  const settled = () => act(() => new Promise((settle) => setTimeout(settle, 200)));
  const DISCARDED = 'Сеанс завершився, незбережені зміни відхилено. Увійдіть знову.';

  it('is said on arrival and not after a reload', async () => {
    const routes = [{ path: '/sign-in', element: <SignIn /> }];
    const sent = { from: '/allocation', ended: true, discarded: true };
    const router = createMemoryRouter(routes, {
      initialEntries: [{ pathname: '/sign-in', state: sent }],
    });
    render(<RouterProvider router={router} />);
    await settled();
    expect(screen.queryByText(DISCARDED)).not.toBeNull();
    expect(screen.queryByText(uk.auth.sessionEnded)).toBeNull();
    const kept = router.state.location.state;
    expect(kept, 'the entry kept more than the place').toEqual({ from: '/allocation' });
    cleanup();

    const reloaded = createMemoryRouter(routes, {
      initialEntries: [{ pathname: '/sign-in', state: kept }],
    });
    render(<RouterProvider router={reloaded} />);
    await settled();
    expect(screen.queryByText(DISCARDED)).toBeNull();
    expect(screen.queryByText(uk.auth.sessionEnded)).toBeNull();
  });
});

// A DELETION'S LANDING says what became of the account, the scheduled one its day, in place of
// «Ви вийшли.», by router state or across Cognito's logout.
describe('the line a deletion’s landing says', () => {
  const settled = () => act(() => new Promise((settle) => setTimeout(settle, 200)));
  const DELETED = 'Обліковий запис видалено.';
  const SCHEDULED =
    'Обліковий запис буде видалено після 29.11.2026. Щоб скасувати, увійдіть до кінця цього дня й натисніть «Скасувати видалення».';
  const cases = [
    [{ kind: 'deleted' }, DELETED],
    [{ kind: 'scheduled', date: '2026-11-29' }, SCHEDULED],
  ] as const;

  it.each(cases)('says %j handed as router state, once', async (cause, line) => {
    const state = signedOutBy(cause);
    const router = createMemoryRouter([{ path: '/sign-in', element: <SignIn /> }], {
      initialEntries: [{ pathname: '/sign-in', state }],
    });
    render(<RouterProvider router={router} />);
    await settled();
    expect(screen.queryByText(line)).not.toBeNull();
    expect(screen.queryByText(uk.auth.signedOut)).toBeNull();
    expect(router.state.location.state, 'the entry kept its state').toBeNull();
  });

  it.each(cases)('says %j carried across Cognito’s logout', async (cause, line) => {
    hold.tab = window.sessionStorage;
    hold.tab.clear();
    carrySignedOut(hold.tab, cause);
    mount();
    await settled();
    expect(screen.queryByText(line)).not.toBeNull();
    expect(hold.tab.length, 'the fact outlived its reading').toBe(0);
  });
});

describe('the address step refuses a press before the token, so the passkey sheet can open', () => {
  it('refuses an empty address on its field, and waits for no token', async () => {
    mount();
    await press(CONTINUE);
    expect(screen.getByText(uk.auth.emailMissing)).toBeTruthy();
    expect(hold.address).not.toHaveBeenCalled();
    expect(button(CONTINUE).disabled).toBe(false);
  });

  it('sends nothing before the token, keeps the button live, and says the check is running', async () => {
    mount();
    type(uk.auth.email, EMAIL);
    await press(CONTINUE);
    expect(hold.address).not.toHaveBeenCalled();
    expect(button(CONTINUE).disabled).toBe(false);
    expect(button(CONTINUE).textContent).toBe(uk.auth.signIn.continue);
    expect(alerts()).toEqual([PENDING]);

    // The check's own word goes when the check passes: it is no longer running.
    hold.address.mockResolvedValueOnce({ kind: 'password', email: EMAIL });
    await emit((w) => w.onToken('address-token'));
    expect(alerts()).toEqual([]);
    await press(CONTINUE);
    expect(hold.address).toHaveBeenCalledTimes(1);
    expect(hold.address.mock.calls[0]?.slice(0, 2)).toEqual([EMAIL, 'address-token']);
  });
});

describe('the password step waits for its own token', () => {
  it('shows «Входимо…» busy from a press before the token, and starts once it comes', async () => {
    await toThePassword();
    expect(hold.props?.reset).toBe(0);
    hold.password.mockResolvedValueOnce({ kind: 'refused', reason: 'wrong' });
    type(uk.auth.password.label, 'Some-Pass-1!');
    await press(SIGN_IN);
    expect(button(SIGN_IN).textContent).toBe(uk.auth.password.busy);
    expect(button(SIGN_IN).disabled).toBe(true);
    expect(hold.password).not.toHaveBeenCalled();

    await emit((w) => w.onToken('password-token'));
    expect(hold.password).toHaveBeenCalledTimes(1);
    expect(hold.password.mock.calls[0]?.slice(0, 3)).toEqual([
      EMAIL,
      'Some-Pass-1!',
      'password-token',
    ]);
  });

  it('refuses an empty password on its field, and waits for no token', async () => {
    await toThePassword();
    await press(SIGN_IN);
    expect(screen.getByText(uk.auth.password.missing)).toBeTruthy();
    expect(button(SIGN_IN).disabled).toBe(false);
    expect(hold.password).not.toHaveBeenCalled();
  });

  // EVERY ANSWER SPENDS THE TOKEN: the widget is reset, and the next start carries the new one.
  it('starts again after a wrong password with a different token', async () => {
    await toThePassword();
    hold.password.mockResolvedValue({ kind: 'refused', reason: 'wrong' });
    await emit((w) => w.onToken('first-token'));
    type(uk.auth.password.label, 'Some-Pass-1!');
    await press(SIGN_IN);
    expect(alerts()).toEqual([uk.auth.password.wrong]);
    expect(widget().reset).toBe(1);

    await press(SIGN_IN);
    expect(hold.password).toHaveBeenCalledTimes(1);
    await emit((w) => w.onToken('second-token'));
    expect(tokensOf(hold.password, 2)).toEqual(['first-token', 'second-token']);
  });
});

// Wave 41: one check per sign-in. The step answers the session the address step holds, and takes
// its widget only once it holds none (signed-out.md § Wave 41).
describe('the password step on the address step’s session', () => {
  const SESSION = { session: 'select-session', username: EMAIL };
  const field = () => screen.getByLabelText<HTMLInputElement>(uk.auth.password.label);

  async function toTheHeldPassword() {
    hold.address.mockResolvedValueOnce({
      kind: 'password',
      email: EMAIL,
      held: SESSION,
    } satisfies SignInOutcome);
    mount();
    type(uk.auth.email, EMAIL);
    await emit((w) => w.onToken('address-token'));
    hold.props = undefined;
    await press(CONTINUE);
  }

  it('shows no widget, and answers the held session at the press with no token', async () => {
    await toTheHeldPassword();
    expect(screen.getByText(uk.auth.password.title)).toBeTruthy();
    expect(screen.queryByTestId('bot-check')).toBeNull();

    hold.password.mockResolvedValueOnce({ kind: 'signedIn', offerPasskey: false });
    type(uk.auth.password.label, 'Some-Pass-1!');
    await press(SIGN_IN);
    expect(hold.password).toHaveBeenCalledTimes(1);
    expect(hold.password.mock.calls[0]?.slice(0, 3)).toEqual([EMAIL, 'Some-Pass-1!', SESSION]);
    expect(hold.address).toHaveBeenCalledTimes(1);
  });

  it('takes its widget after a refused password, and the next press starts afresh on its token', async () => {
    await toTheHeldPassword();
    hold.password.mockResolvedValue({ kind: 'refused', reason: 'wrong' });
    type(uk.auth.password.label, 'Some-Pass-1!');
    await press(SIGN_IN);
    expect(alerts()).toEqual([uk.auth.password.wrong]);
    expect(field().value).toBe('Some-Pass-1!');
    expect(screen.getByTestId('bot-check')).toBeTruthy();

    await press(SIGN_IN);
    expect(hold.password).toHaveBeenCalledTimes(1);
    await emit((w) => w.onToken('fresh-token'));
    expect(tokensOf(hold.password, 2)).toEqual([SESSION, 'fresh-token']);
  });

  // Nothing reached Cognito, so the session is still the one to answer.
  it('keeps the held session through an offline refusal, and shows no widget', async () => {
    await toTheHeldPassword();
    hold.password.mockResolvedValue({ kind: 'refused', reason: 'offline' });
    type(uk.auth.password.label, 'Some-Pass-1!');
    await press(SIGN_IN);
    expect(screen.queryByTestId('bot-check')).toBeNull();
    await press(SIGN_IN);
    expect(tokensOf(hold.password, 2)).toEqual([SESSION, SESSION]);
  });

  // At 360 the widget stands 4 past each side of the field; the fold that clips it while it opens
  // takes the same overhang, so nothing is cut (BotCheck's slot).
  it('gives the opening slot the widget’s overhang, so its clip cuts nothing', async () => {
    await toTheHeldPassword();
    hold.password.mockResolvedValueOnce({ kind: 'refused', reason: 'wrong' });
    type(uk.auth.password.label, 'Some-Pass-1!');
    await press(SIGN_IN);
    const fold = screen.getByTestId('bot-check').parentElement!.parentElement!.parentElement!;
    expect([...fold.classList]).toContain('mx-[min(0px,calc((100%_-_300px)/2))]');
  });

  // E1: the press keeps waiting while the widget enters, and its token sends a fresh start.
  it('keeps «Входимо…» through an expired session, and starts afresh on the widget’s token', async () => {
    await toTheHeldPassword();
    hold.password.mockResolvedValueOnce({ kind: 'stale' });
    type(uk.auth.password.label, 'Some-Pass-1!');
    await press(SIGN_IN);

    expect(screen.getByTestId('bot-check')).toBeTruthy();
    expect(button(SIGN_IN).textContent).toBe(uk.auth.password.busy);
    expect(button(SIGN_IN).disabled).toBe(true);
    expect(alerts()).toEqual([]);
    expect(field().value).toBe('Some-Pass-1!');
    expect(hold.password).toHaveBeenCalledTimes(1);

    hold.password.mockResolvedValueOnce({ kind: 'refused', reason: 'wrong' });
    await emit((w) => w.onToken('fresh-token'));
    expect(hold.password).toHaveBeenCalledTimes(2);
    expect(hold.password.mock.calls[1]?.slice(0, 3)).toEqual([
      EMAIL,
      'Some-Pass-1!',
      'fresh-token',
    ]);
    expect(hold.address).toHaveBeenCalledTimes(1);
  });

  // M2: the slot opens from 0 to 65 with the widget's fade, together, over 300 ms on ease-soft.
  it('opens the widget’s slot with its height and a fade, and no slide', async () => {
    await toTheHeldPassword();
    hold.password.mockResolvedValueOnce({ kind: 'refused', reason: 'wrong' });
    type(uk.auth.password.label, 'Some-Pass-1!');
    await press(SIGN_IN);
    const inner = screen.getByTestId('bot-check').parentElement!;
    const fold = inner.parentElement!.parentElement!;
    expect([...fold.classList]).toEqual(
      expect.arrayContaining([
        'transition-[grid-template-rows]',
        'ease-soft',
        'duration-300',
        'starting:grid-rows-[0fr]',
      ]),
    );
    expect([...inner.classList]).toEqual(expect.arrayContaining(['animate-in', 'fade-in']));
    expect([...inner.classList].filter((c) => c.startsWith('slide-'))).toEqual([]);
  });

  it('arrives with its widget already in place, unmoving, when no session is held', async () => {
    await toThePassword();
    expect(screen.getByTestId('bot-check')).toBeTruthy();
    expect(document.querySelector('.animate-in')).toBeNull();
    expect(document.querySelector('.transition-\\[grid-template-rows\\]')).toBeNull();
  });

  // Cognito takes the password on a passkey challenge's session too (COGNITO-POOL-PARAMS.md), as
  // long as no credential has answered it.
  describe('from the passkey step', () => {
    const PASSKEY_SESSION = { session: 'passkey-session', username: EMAIL };
    const usePassword = () => button(new RegExp(uk.auth.passkey.usePassword));

    it('arrives holding the session a cancelled sheet left unanswered', async () => {
      hold.address.mockImplementationOnce(
        async (_: string, __: string, ___: unknown, onPasskey: (...a: unknown[]) => void) => {
          onPasskey(EMAIL, PASSKEY_SESSION);
          return { kind: 'refused', reason: 'notFinished' } satisfies SignInOutcome;
        },
      );
      mount();
      type(uk.auth.email, EMAIL);
      await emit((w) => w.onToken('address-token'));
      await press(CONTINUE);
      await act(async () => usePassword().click());

      expect(screen.getByText(uk.auth.password.title)).toBeTruthy();
      expect(screen.queryByTestId('bot-check')).toBeNull();
      hold.password.mockResolvedValueOnce({ kind: 'signedIn', offerPasskey: false });
      type(uk.auth.password.label, 'Some-Pass-1!');
      await press(SIGN_IN);
      expect(hold.password.mock.calls[0]?.[2]).toEqual(PASSKEY_SESSION);
    });

    it('arrives with its widget once a credential has answered the session', async () => {
      hold.sheet.mockResolvedValueOnce({});
      hold.address.mockImplementationOnce(
        async (_: string, __: string, deps: SignInDeps, onPasskey: (...a: unknown[]) => void) => {
          onPasskey(EMAIL, PASSKEY_SESSION);
          await deps.authenticate({ challenge: 'c' });
          return { kind: 'refused', reason: 'notFinished' } satisfies SignInOutcome;
        },
      );
      mount();
      type(uk.auth.email, EMAIL);
      await emit((w) => w.onToken('address-token'));
      await press(CONTINUE);
      await act(async () => usePassword().click());

      expect(screen.getByText(uk.auth.password.title)).toBeTruthy();
      expect(screen.getByTestId('bot-check')).toBeTruthy();
    });
  });
});

describe('the passkey step’s retry takes a widget of its own', () => {
  async function toTheRetry() {
    hold.address.mockImplementationOnce(
      async (_: string, __: string, ___: unknown, onPasskey: (email: string) => void) => {
        onPasskey(EMAIL);
        return { kind: 'refused', reason: 'notFinished' } satisfies SignInOutcome;
      },
    );
    mount();
    type(uk.auth.email, EMAIL);
    await emit((w) => w.onToken('address-token'));
    hold.props = undefined;
    await press(CONTINUE);
  }

  it('enters with the not-finished sentence, refuses a press before its token, then starts', async () => {
    await toTheRetry();
    expect(alerts()).toEqual([uk.auth.passkey.notFinished]);
    expect(screen.getByTestId('bot-check')).toBeTruthy();

    await press(RETRY);
    expect(hold.address).toHaveBeenCalledTimes(1);
    expect(alerts()).toEqual([uk.auth.passkey.notFinished, PENDING]);

    hold.address.mockResolvedValueOnce({ kind: 'refused', reason: 'notFinished' });
    await emit((w) => w.onToken('retry-token'));
    expect(alerts()).toEqual([uk.auth.passkey.notFinished]);
    await press(RETRY);
    expect(tokensOf(hold.address, 1)).toEqual(['address-token', 'retry-token']);
  });

  // The spec's «Перенесено»: the slot and the link fade in with the sentence, on StepAlert's fade.
  it('fades its widget slot and link in with the sentence', async () => {
    await toTheRetry();
    const motion = (el: Element | null | undefined) =>
      [...(el?.classList ?? [])].filter((c) => /^(animate-|duration-|ease-|fade-)/.test(c)).sort();
    const sentence = motion(screen.getByRole('alert'));
    expect(sentence).toContain('animate-in');
    expect(motion(screen.getByTestId('bot-check').parentElement)).toEqual(sentence);
    expect(motion(button(RETRY).closest('p'))).toEqual(sentence);
  });

  it('shows no widget while the sheet is open', async () => {
    let finish: (outcome: SignInOutcome) => void = () => {};
    hold.address.mockImplementationOnce(
      (_: string, __: string, ___: unknown, onPasskey: (email: string) => void) => {
        onPasskey(EMAIL);
        return new Promise<SignInOutcome>((resolve) => (finish = resolve));
      },
    );
    mount();
    type(uk.auth.email, EMAIL);
    await emit((w) => w.onToken('address-token'));
    await press(CONTINUE);
    expect(screen.getByText(uk.auth.passkey.title)).toBeTruthy();
    expect(screen.queryByTestId('bot-check')).toBeNull();
    await act(async () => finish({ kind: 'refused', reason: 'notFinished' }));
    expect(screen.getByTestId('bot-check')).toBeTruthy();
  });
});

// After the sheet closes the step stays, its lead turning to «Входимо…» over the sentence it
// replaces, and both its controls busy until the relay answers.
describe('a passkey being verified', () => {
  let closeSheet: () => void = () => {};
  let answer: (outcome: SignInOutcome) => void = () => {};

  async function toTheSheet() {
    hold.sheet.mockImplementationOnce(() => new Promise((close) => (closeSheet = () => close({}))));
    hold.address.mockImplementationOnce(
      async (_: string, __: string, deps: SignInDeps, onPasskey: (email: string) => void) => {
        onPasskey(EMAIL);
        await deps.authenticate({ challenge: 'c' });
        return new Promise<SignInOutcome>((resolve) => (answer = resolve));
      },
    );
    mount();
    type(uk.auth.email, EMAIL);
    await emit((w) => w.onToken('address-token'));
    await press(CONTINUE);
  }
  const line = () => screen.getByRole('status');
  const change = () => screen.getByRole('button', { name: uk.auth.changeLabel });
  const passwordButton = () => button(new RegExp(uk.auth.passkey.usePassword));
  const busy = () => [change(), passwordButton()].map((b) => b.getAttribute('aria-disabled'));

  it('reads «Входимо…» in the line the lead stood in, the lead held beneath it unread', async () => {
    await toTheSheet();
    // Present and silent since the step appeared, so the word it gains is announced.
    const before = line();
    expect(before.textContent).toBe('');
    expect(screen.getByText(uk.auth.passkey.lead).getAttribute('aria-hidden')).toBeNull();
    expect(busy()).toEqual([null, null]);

    await act(async () => closeSheet());
    expect(line()).toBe(before);
    expect(before.textContent).toBe('Входимо…');
    expect(screen.getByText(uk.auth.passkey.lead).getAttribute('aria-hidden')).toBe('true');
    expect(busy()).toEqual(['true', 'true']);
  });

  it('keeps its step when «Змінити» or «Увійти з паролем» is pressed', async () => {
    await toTheSheet();
    await act(async () => closeSheet());
    await act(async () => change().click());
    await act(async () => passwordButton().click());
    expect(screen.getByText(uk.auth.passkey.title)).toBeTruthy();
    expect(screen.queryByLabelText(uk.auth.password.label)).toBeNull();
    expect(screen.queryByLabelText(uk.auth.email)).toBeNull();
  });

  // The lead coming back is not news: a refusal announces its own sentence, and no window is open.
  it('gives the controls and the lead back with the refusal, and announces only the refusal', async () => {
    await toTheSheet();
    await act(async () => closeSheet());
    await act(async () => answer({ kind: 'refused', reason: 'notFinished' }));
    expect(alerts()).toEqual([uk.auth.passkey.notFinished]);
    expect(line().textContent).toBe('');
    expect(screen.getByText(uk.auth.passkey.lead).getAttribute('aria-hidden')).toBeNull();
    expect(busy()).toEqual([null, null]);
    await act(async () => passwordButton().click());
    expect(screen.getByLabelText(uk.auth.password.label)).toBeTruthy();
  });
});

describe('«Встановіть пароль» answers the held challenge, and starts nothing', () => {
  async function toTheNewPassword() {
    await toThePassword();
    hold.password.mockResolvedValueOnce({ kind: 'newPassword', email: EMAIL, held: HELD });
    await emit((w) => w.onToken('password-token'));
    type(uk.auth.password.label, 'Temporary-1!');
    await press(SIGN_IN);
  }
  const SAVE = new RegExp(`${uk.auth.setPassword.submit}|${uk.auth.setPassword.busy}`);

  it('answers the held challenge with the new password, with no token and no start', async () => {
    await toTheNewPassword();
    expect(screen.queryByTestId('bot-check')).toBeNull();
    hold.newPassword.mockResolvedValueOnce({ kind: 'signedIn', offerPasskey: true });
    type(uk.auth.setPassword.label, 'My-Own-Pass-8!');
    await press(SAVE);
    expect(hold.newPassword.mock.calls[0]?.slice(0, 2)).toEqual([HELD, 'My-Own-Pass-8!']);
    expect(hold.address).toHaveBeenCalledTimes(1);
    expect(hold.password).toHaveBeenCalledTimes(1);
  });

  it('returns an expired session to the password step, and keeps the new password for it', async () => {
    await toTheNewPassword();
    hold.newPassword.mockResolvedValueOnce({ kind: 'refused', reason: 'expired' });
    type(uk.auth.setPassword.label, 'My-Own-Pass-8!');
    await press(SAVE);

    expect(screen.getByText(EMAIL)).toBeTruthy();
    const field = screen.getByLabelText<HTMLInputElement>(uk.auth.password.label);
    expect(field.value).toBe('');
    expect(document.activeElement).toBe(field);
    expect(alerts()).toEqual([EXPIRED]);

    hold.password.mockResolvedValueOnce({ kind: 'newPassword', email: EMAIL, held: HELD });
    await emit((w) => w.onToken('another-token'));
    type(uk.auth.password.label, 'Temporary-1!');
    await press(SIGN_IN);
    expect(screen.getByLabelText<HTMLInputElement>(uk.auth.setPassword.label).value).toBe(
      'My-Own-Pass-8!',
    );
  });
});

// `motion.md` § Signed, E2, reaching a route's steps (`open-values-shell-controls.md` § Signed).
describe('a step swap', () => {
  it('fades the leaving step out through the exit, and the next step has no fade of its own', async () => {
    const { exits, restore } = recordExits();
    try {
      await toThePassword();
      expect(exits).toHaveLength(1);
      expect(exits[0]).toContain(uk.auth.signIn.title);
      expect(screen.getByRole('heading', { name: uk.auth.password.title })).toBeTruthy();
      expect(document.querySelector('.animate-in')).toBeNull();
    } finally {
      restore();
    }
  });
});
