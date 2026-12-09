import { describe, expect, it } from 'vitest';

import { COLOR_KEYS } from '@quirenote/core/colors';
import { en, uk } from './messages';

// `Dict = typeof en` already makes a missing or extra key a COMPILE error, so
// these tests deliberately cover what the type cannot see:
//  · a key present in both but left in English in `uk` — type-correct, wrong
//  · an interpolation the English probe emits, dropped in the translation
//  · a trailing value a `uk` entry quietly stops taking
//  · a shape that drifted through an `as` cast someone added later
// A test that only re-asserted key equality would pass by construction.

type Node = string | ((...args: never[]) => string) | { [k: string]: Node };

/** Every leaf, as `a.b.c` -> value. */
function leaves(node: Node, prefix = ''): Map<string, Node> {
  const out = new Map<string, Node>();
  if (typeof node !== 'object') {
    out.set(prefix, node);
    return out;
  }
  for (const [k, v] of Object.entries(node)) {
    for (const [key, val] of leaves(v as Node, prefix ? `${prefix}.${k}` : k)) out.set(key, val);
  }
  return out;
}

const EN = leaves(en as unknown as Node);
const UK = leaves(uk as unknown as Node);

// A function is read in the one branch that `'·'` arguments take, not in every branch.
const text = (value: Node) => {
  if (typeof value === 'string') return value;
  const fn = value as (...a: never[]) => string;
  return fn(...(Array.from({ length: fn.length }, () => '·') as never[]));
};

/** Keys whose value is legitimately identical in both languages. */
const SHARED = new Set([
  // Each language names ITSELF in its own script, in both dictionaries —
  // identical values here are the requirement, not a miss.
  'settings.language.uk',
  'settings.language.en',
  // A financial acronym, spelled the same in both — the "(ann.)" variant beside
  // it is what carries the translated word.
  'analytics.yield.xirr',
  // The archive's column, the same acronym: the spot check prints the stored yield under it.
  'archive.spot.ytm',
  // A whole-number placeholder: no thousands mark and no decimals, so there is
  // nothing for a convention to change.
  'asset.placeholder.targetPct',
  // An ISIN and a slug are Latin identifiers the provider publishes and the user types as
  // published, so neither language translates the example.
  'asset.placeholder.bondRef',
  'asset.placeholder.fundRef',
  // A provider's name, which neither language translates.
  'profile.google',
  // The provider and its funds, named as it names them.
  'archive.repairs.observe.sources.inzhur',
  'archive.repairs.import.names.inzhur-reit',
  'archive.repairs.import.names.inzhur-energy',
]);

describe('the dictionaries', () => {
  it('have the same leaves', () => {
    expect([...UK.keys()].sort()).toEqual([...EN.keys()].sort());
  });

  it('agree on which leaves are functions', () => {
    for (const [key, value] of EN) {
      expect(typeof UK.get(key), key).toBe(typeof value);
    }
  });

  it('agree on how many values each function takes', () => {
    // A `uk` entry declaring FEWER parameters than `en` still satisfies `Dict`:
    // assignability matches positionally, so dropping the TRAILING one is no compile
    // error. The interpolation test below misses it whenever the probe's own English
    // output lacks that marker, as `problemCount`'s does.
    for (const [key, value] of EN) {
      if (typeof value !== 'function') continue;
      const ukFn = UK.get(key) as (...args: never[]) => string;
      const detail = `${key} — Ukrainian takes ${ukFn.length}, English ${value.length}`;
      expect(ukFn.length, detail).toBe(value.length);
    }
  });

  it('leave nothing untranslated', () => {
    const untranslated = [...EN]
      .filter(
        ([key, value]) =>
          typeof value === 'string' &&
          // An empty string has nothing to translate — `couponFrequency.none`
          // is the deliberate absence of a frequency word, not a missed one.
          value !== '' &&
          !SHARED.has(key) &&
          UK.get(key) === value,
      )
      .map(([key]) => key);
    expect(untranslated).toEqual([]);
  });

  it('keep every interpolation the English probe emits', () => {
    // A translated body can take an argument and never emit it.
    for (const [key, value] of EN) {
      if (typeof value !== 'function') continue;
      const ukFn = UK.get(key);
      expect(typeof ukFn, key).toBe('function');
      // Marker arguments, tried as plain strings first and then wrapped in
      // arrays: `warning.rowsRemoved` takes a string[] and joins it, so a bare
      // string argument throws rather than producing a probeable sentence.
      const call = (fn: unknown, wrap: boolean) => {
        const args = Array.from({ length: value.length }, (_, i) =>
          wrap ? [`«${i}»`] : `«${i}»`,
        ) as never[];
        return (fn as (...a: never[]) => string)(...args);
      };
      let wrap = false;
      let enOut: string;
      try {
        enOut = call(value, false);
      } catch {
        wrap = true;
        enOut = call(value, true);
      }
      const ukOut = call(ukFn, wrap);
      for (let i = 0; i < value.length; i++) {
        // The rule is "the translation must not drop what the original keeps", NOT
        // "every argument must appear". Some of these strings branch — `problemCount`
        // mentions its second argument only when fewer rows are shown than found — and
        // marker arguments make the comparison that picks the branch false, so demanding
        // both markers unconditionally would fail a correct pair.
        if (!enOut.includes(`«${i}»`)) continue;
        expect(ukOut, `${key} — Ukrainian drops «${i}» that English keeps`).toContain(`«${i}»`);
      }
    }
  });

  it('write Ukrainian in Cyrillic, so a stray English string cannot hide', () => {
    // The test hunts for stray ENGLISH, so the precondition is Latin letters: a leaf
    // with none cannot be English. That exempts pure figures like `10 000,00` without
    // a hand-maintained list; short tokens are not evidence either way.
    for (const [key, value] of UK) {
      if (typeof value !== 'string' || SHARED.has(key) || value.length < 8) continue;
      if (!/[A-Za-z]/.test(value)) continue;
      expect(/[а-яіїєґА-ЯІЇЄҐ]/.test(value), `${key}: ${value}`).toBe(true);
    }
  });
});

// The ordinal edge cases are the part of the deleted date-labels.test.ts that had real
// logic and no other guard; the months are dictionary data now.
describe('day-of-month', () => {
  it('formats English ordinal suffixes, including the 11-13 exception', () => {
    const d = en.dates.dayOfMonth;
    expect(d(1)).toBe('1st');
    expect(d(2)).toBe('2nd');
    expect(d(3)).toBe('3rd');
    expect(d(10)).toBe('10th');
    expect(d(11)).toBe('11th'); // not "11st"
    expect(d(12)).toBe('12th');
    expect(d(13)).toBe('13th');
    expect(d(21)).toBe('21st');
    expect(d(25)).toBe('25th');
  });

  it('writes the Ukrainian day with its genitive marker instead', () => {
    expect(uk.dates.dayOfMonth(10)).toBe('10-го');
    expect(uk.dates.dayOfMonth(1)).toBe('1-го');
  });

  it('indexes months by (month - 1), as the chart axes do', () => {
    expect(en.dates.monthShort[1]).toBe('Feb');
    expect(en.dates.monthShort[6]).toBe('Jul');
    expect(uk.dates.monthShort[1]).toBe('лют');
    expect(en.dates.monthFull[5]).toBe('June');
    expect(uk.dates.monthFull[5]).toBe('червень');
  });
});

// The «Атрибути» maturity fact's note: «днів» follows the plural rule (attributes-chart.md § Signed).
describe('the days to maturity', () => {
  it('takes each Ukrainian form, through the 11-14 band and back at 21', () => {
    const days = uk.analytics.attributes.daysLeft;
    expect(days(1)).toBe('ще 1 день');
    expect(days(2)).toBe('ще 2 дні');
    expect(days(4)).toBe('ще 4 дні');
    expect(days(5)).toBe('ще 5 днів');
    expect(days(11)).toBe('ще 11 днів');
    expect(days(14)).toBe('ще 14 днів');
    expect(days(20)).toBe('ще 20 днів');
    expect(days(21)).toBe('ще 21 день');
    expect(days(22)).toBe('ще 22 дні');
  });

  it('keeps English to its two forms', () => {
    expect(en.analytics.attributes.daysLeft(1)).toBe('1 day left');
    expect(en.analytics.attributes.daysLeft(21)).toBe('21 days left');
  });
});

// `plural` is private, so the delete-cascade sentence is what tests it: two counts in
// one string, which is where a form is most likely to be picked for the wrong count.
// The 11-14 band is the exception a naive implementation gets wrong.
describe('the delete-cascade sentence', () => {
  const body = (tx: number, days: number) => uk.assets.deleteBody(tx, days);

  it('picks all three Ukrainian forms, per count independently', () => {
    expect(body(1, 1)).toContain('1 транзакцію');
    expect(body(1, 1)).toContain('за 1 день');
    expect(body(2, 3)).toContain('2 транзакції');
    expect(body(2, 3)).toContain('за 3 дні');
    expect(body(5, 8)).toContain('5 транзакцій');
    expect(body(5, 8)).toContain('за 8 днів');
    // Zero is reachable: an asset can be created and deleted untouched.
    expect(body(0, 0)).toContain('0 транзакцій');
    expect(body(0, 0)).toContain('за 0 днів');
  });

  it('takes the many form through the 11-14 band and the one form at 21', () => {
    expect(body(11, 14)).toContain('11 транзакцій');
    expect(body(11, 14)).toContain('за 14 днів');
    expect(body(21, 22)).toContain('21 транзакцію');
    expect(body(21, 22)).toContain('за 22 дні');
    expect(body(111, 112)).toContain('111 транзакцій');
    expect(body(111, 112)).toContain('за 112 днів');
  });

  it('keeps English to its two forms', () => {
    expect(en.assets.deleteBody(1, 1)).toContain('1 transaction and');
    expect(en.assets.deleteBody(1, 1)).toContain('on 1 day.');
    expect(en.assets.deleteBody(2, 0)).toContain('2 transactions and');
    expect(en.assets.deleteBody(2, 0)).toContain('on 0 days.');
  });
});

// «Внесок» reads as a bank deposit, a contribution or a fee; «Поповнення» is what a broker calls
// the top-up. Every string that names the type or its sum follows the label.
describe('the deposit type', () => {
  it('reads «Поповнення» in Ukrainian and stays "Deposit" in English', () => {
    expect(uk.transaction.types.deposit).toBe('Поповнення');
    expect(en.transaction.types.deposit).toBe('Deposit');
  });

  it('leaves no Ukrainian string on the old word, the sums included', () => {
    // The noun, its forms, the participle «внесено» and the verbal noun «внесення»; not the
    // verb, which a future «внесіть» may still need.
    const stale = [...UK].filter(([, value]) => /внес(?:ок|к|ен)/iu.test(text(value)));
    expect(stale.map(([key]) => key)).toEqual([]);
  });
});

// The reminders sit in one card (notices-and-toasts.md § Signed, R3), and its label is the card's
// name for a screen reader too. Settings names its rows with the card's word.
describe('the reminders card', () => {
  it('is named «Нагадування» in Ukrainian and "Reminders" in English', () => {
    expect(uk.reminders.title).toBe('Нагадування');
    expect(en.reminders.title).toBe('Reminders');
  });

  it('calls the rows reminders in Settings, the rest of each line unchanged', () => {
    expect([uk.settings.reminders.helper, uk.settings.reminders.dismissedHelper]).toEqual([
      'Нагадування в застосунку про пропущені котирування, найближчі та прострочені купони й погашення. Нічого не залишає застосунок.',
      'Відхилені нагадування лишаються прихованими, доки не мине їхня дата.',
    ]);
    expect([en.settings.reminders.helper, en.settings.reminders.dismissedHelper]).toEqual([
      'In-app reminders for missing quotes, upcoming and overdue coupons, and maturities. Nothing leaves the app.',
      'Dismissed reminders stay hidden until their date passes.',
    ]);
  });

  // Values only: `importing.preview.banner` is a key name, and the import's replace warning is
  // still a banner.
  it('leaves no string in either language calling them banners', () => {
    const stale = [...UK, ...EN].filter(([, value]) => /банер|banner/iu.test(text(value)));
    expect(stale.map(([key]) => key)).toEqual([]);
  });
});

// The rest of the Ukrainian copy calls the app a «застосунок»; a sign-out and its failure say the
// same, «із» before «з» as Pravopys 2019 §25.2 asks.
describe('the sign-out lines', () => {
  it('say the app was left, or not, in the word the rest of the copy uses', () => {
    expect(uk.auth.signedOut).toBe('Ви вийшли із застосунку.');
    expect(uk.auth.signOutFailed).toBe(
      'Не вдалося вийти — ви досі в застосунку. Спробуйте ще раз.',
    );
  });

  // `uk.auth` only: «Системна» elsewhere is the device's theme, not the app.
  it('leave no auth string calling the app a system', () => {
    const stale = [...UK].filter(
      ([key, value]) => key.startsWith('auth.') && /систем/iu.test(text(value)),
    );
    expect(stale.map(([key]) => key)).toEqual([]);
  });
});

// A sign-in on its way in says the password step's own busy word.
describe('the way in', () => {
  it('says «Входимо…», the word the password step already says while it signs in', () => {
    expect([uk.auth.signingIn, en.auth.signingIn]).toEqual([
      uk.auth.password.busy,
      en.auth.password.busy,
    ]);
  });
});

describe('the reused temporary password', () => {
  // The words the owner ruled: what happened, then the fix the lead
  // already asks for, in its own last words.
  it('names the temporary password and says to choose another', () => {
    expect(en.auth.setPassword.reused).toBe('That’s the temporary password. Choose your own.');
    expect(uk.auth.setPassword.reused).toBe('Це тимчасовий пароль. Придумайте власний.');
  });
});

describe('the bot check', () => {
  // A step that did not finish, and a connection: the house's two failure shapes.
  it('says the check did not finish, and that it could not load', () => {
    expect(en.auth.botCheck.failed).toBe('The security check didn’t finish. Try again.');
    expect(uk.auth.botCheck.failed).toBe('Перевірку безпеки не завершено. Спробуйте ще раз.');
    expect(en.auth.botCheck.unavailable).toBe(
      'The security check couldn’t load. Check your connection or ad blocker, then reload the page.',
    );
    expect(uk.auth.botCheck.unavailable).toBe(
      'Не вдалося завантажити перевірку безпеки. Перевірте мережу чи блокувальник реклами й оновіть сторінку.',
    );
  });
});

describe('the account slot signed out', () => {
  // The status is the negative of the row's own fallback, and the entry says what `/apply`'s link
  // to `/sign-in` says (*Two shells, one breakpoint*).
  it('reads not signed in, then the word the sign-in link already uses', () => {
    expect(en.auth.notSignedIn).toBe('Not signed in');
    expect(uk.auth.notSignedIn).toBe('Ви не ввійшли');
    expect(en.auth.signInEntry).toBe(en.auth.apply.signInLink);
    expect(uk.auth.signInEntry).toBe(uk.auth.apply.signInLink);
    expect(uk.auth.signInEntry).toBe('Увійти');
  });
});

// A declined application is deleted with its identity, so `rejected` reaches only an active account
// a super-admin disabled (*Auth model*): Google's words for that (support.google.com/accounts/answer/40695),
// and the privacy notice's address.
describe('the rejected answer', () => {
  it('says the account is disabled and where to ask why, in both languages', () => {
    expect(en.auth.rejected).toEqual({
      title: 'Your account is disabled',
      lead: 'Access to it is closed. To ask why, write to support@quirenote.com.',
    });
    expect(uk.auth.rejected).toEqual({
      title: 'Обліковий запис вимкнено',
      lead: 'Доступ до нього закрито. Щоб дізнатися причину, напишіть на support@quirenote.com.',
    });
  });

  it('names no declined application and no closure for good', () => {
    const copy = [en, uk].flatMap(({ auth: { rejected } }) => [rejected.title, rejected.lead]);
    expect(
      copy.filter((line) =>
        /application|заявк|won’t get access|не отримає|never|назавжди/iu.test(line),
      ),
    ).toEqual([]);
    for (const { auth } of [en, uk]) expect(auth.rejected.lead).toContain('support@quirenote.com');
  });
});

describe('the not-found and failure states', () => {
  const BOUNDARY = [...EN, ...UK].filter(([key]) => key.startsWith('boundary.'));

  // GOV.UK's not-found page, and one failure sentence for every unexpected problem, in the app's
  // «Не вдалося …» voice.
  it('say what the brief says, in both languages', () => {
    expect(en.boundary.notFound).toEqual({
      title: 'Page not found',
      lead: 'If you typed the address, check it is correct. If you pasted it, check you copied all of it.',
      home: 'Go to Daily quotes',
      homeAdmin: 'Go to Price archive',
    });
    expect(uk.boundary.notFound).toEqual({
      title: 'Сторінку не знайдено',
      lead: 'Якщо ви вводили адресу, перевірте, чи вона правильна. Якщо вставляли — чи скопіювали її повністю.',
      home: 'Перейти до щоденних котирувань',
      homeAdmin: 'Перейти до архіву цін',
    });
    expect(en.boundary.failed).toEqual({
      title: 'This page couldn’t be shown',
      lead: 'Reload the page to try again. Reloading won’t delete your data.',
      reload: 'Reload the page',
    });
    expect(uk.boundary.failed).toEqual({
      title: 'Не вдалося показати сторінку',
      lead: 'Перезавантажте сторінку, щоб спробувати ще раз. Від цього ваші дані не зникнуть.',
      reload: 'Перезавантажити сторінку',
    });
  });

  // GOV.UK rules out "technical jargon like 404" and "informal or humorous words like oops".
  it('name no status code and say no oops', () => {
    expect(BOUNDARY).toHaveLength(14);
    for (const [key, value] of BOUNDARY) {
      expect(String(value), key).not.toMatch(/\b[45]\d\d\b/);
      expect(String(value), key).not.toMatch(/\boops\b|упс/iu);
    }
  });
});

describe('the rows-ahead chip', () => {
  // The owner's words on #358 ("listed, marked as not yet counted"); the title names the row's
  // own date in full.
  it('says not yet counted, and from which day, in both languages', () => {
    expect(en.transaction.ahead).toBe('Not yet counted');
    expect(uk.transaction.ahead).toBe('Ще не враховано');
    expect(en.transaction.aheadTitle('12 Oct 2026')).toBe('Counts from 12 Oct 2026.');
    expect(uk.transaction.aheadTitle('12.10.2026')).toBe('Враховується з 12.10.2026.');
  });
});

// The asset dialog's «Колір» field and the eight names it lists, in slot order
// (asset-palette-parchment.md § Signed, N3).
describe('the asset colour copy', () => {
  it('names the field in both languages', () => {
    expect(uk.asset.field.color).toBe('Колір');
    expect(en.asset.field.color).toBe('Colour');
  });

  it('names the eight colours in slot order, in both languages', () => {
    expect(COLOR_KEYS.map((k) => uk.asset.colorName[k])).toEqual([
      'Мідний',
      'Бронзовий',
      'Сланцевий',
      'Лавандовий',
      'Оливковий',
      'Трояндовий',
      'Патиновий',
      'Моховий',
    ]);
    expect(COLOR_KEYS.map((k) => en.asset.colorName[k])).toEqual([
      'Copper',
      'Bronze',
      'Slate',
      'Lavender',
      'Olive',
      'Rose',
      'Patina',
      'Moss',
    ]);
  });
});

// forms-and-dialogs.md § Перенесено: the note's refusal names the bound and nothing more.
describe('the note’s refusal', () => {
  it('reads «Нотатка — не більше 100 символів.», and its English twin matches', () => {
    expect(uk.transaction.noteTooLong).toBe('Нотатка — не більше 100 символів.');
    expect(en.transaction.noteTooLong).toBe('A note is at most 100 characters.');
  });
});

// loading-and-compositions.md § Перенесено: on the month axis the subtitle and the footnote name
// months, not days; the day axis keeps its words.
describe('«Сезонність» on the month axis', () => {
  it('words the subtitle and the footnote by month, and the day axis is unchanged', () => {
    expect(uk.screen.seasonality.subtitleByMonth).toBe(
      'Коли гроші справді приходять — дохід за місяцями року',
    );
    expect(en.screen.seasonality.subtitleByMonth).toBe(
      'When money actually arrives — income by month of the year',
    );
    expect(uk.analytics.prose.seasonalityNoteByMonth).toBe(
      '* очікувано — місяці, у які актив платить за розкладом купонів і сам ще не платив. Сірі стовпчики = місяці без доходу У ВИБРАНОМУ ПЕРІОДІ.',
    );
    expect(en.analytics.prose.seasonalityNoteByMonth).toBe(
      '* expected — months in which the asset pays on its coupon schedule and has not paid yet. Gray stubs = months with no income IN THE SELECTED PERIOD.',
    );
    expect(uk.analytics.prose.seasonalityNoteByMonth).toMatch(/місяц/);
    expect(en.analytics.prose.seasonalityNoteByMonth).toMatch(/month/);
    expect(uk.analytics.prose.seasonalityNoteByMonth).not.toMatch(/дн|день/i);
    expect(en.analytics.prose.seasonalityNoteByMonth).not.toMatch(/\bdays?\b/i);
    expect(uk.screen.seasonality.subtitle).toBe(
      'Коли гроші справді приходять — дохід за днями місяця',
    );
    expect(en.screen.seasonality.subtitle).toBe(
      'When money actually arrives — income by day of month',
    );
  });
});
