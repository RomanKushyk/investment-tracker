# Cognito — the parameters a pool cannot change, and what it refuses

Rehearsed on a throwaway pool created and deleted the same day, because a wrong answer here is not an edit — it is recreating the pool with users already in it. The shape being checked is pinned under "Auth model" in [`../DECISIONS.md`](../DECISIONS.md): Essentials, one account per email, and a bounded refresh token that rotates.

**This file is the one place the retired ten-year spelling still appears, and deliberately so** — the rehearsal's own CLI call and Cognito's documented ceiling are measured facts about the product, not reasons for anything here. The guard in `infra/src/cognito-pool.test.ts` that keeps that spelling out of the rest of the tree exempts this file by name for exactly that reason.

**Three parameters are create-time only, not one.** `UsernameAttributes` is the one the decision names. `UsernameConfiguration` is the one it does not, and leaving it out is what breaks "one account per email". `Schema`'s required flags are the third.

Two sources are quoted throughout and never mixed with what the pool actually did: the developer guide's [Customizing sign-in attributes](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-attributes.html#user-pool-settings-aliases) and the [`CreateUserPool`](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_CreateUserPool.html) / [`UpdateUserPool`](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_UpdateUserPool.html) API references. **What is changeable is decided by whether `UpdateUserPool` lists the parameter at all** — checkable without a pool, and the test used below. Its sample request is not: it echoes a `DescribeUserPool` body and shows fields that are not request parameters.

## The calls, verbatim

```json
{
  "PoolName": "quirenote-rehearsal-a54",
  "UsernameAttributes": ["email"],
  "UserPoolTier": "ESSENTIALS",
  "DeletionProtection": "INACTIVE",
  "Schema": [{ "Name": "email", "Required": true }]
}
```

```sh
aws cognito-idp create-user-pool --region eu-north-1 --cli-input-json "$(cat pool.json)"
# and, between the second and third sign-up below — no code was ever delivered,
# so ConfirmSignUp was impossible and only the admin path could confirm the user
aws cognito-idp admin-confirm-sign-up --region eu-north-1 \
  --user-pool-id "$POOL" --username rehearsal-one@quirenote.com
```

## Create-time only, chosen, or defaulted

`DescribeUserPool` read back immediately after creation says which values the pool ended up with. It does **not** say which of them can still change — that comes from `UpdateUserPool`'s parameter list.

| Parameter | Status | Value | Why |
|---|---|---|---|
| `UsernameAttributes` | **CREATE-TIME ONLY** | `["email"]` | "After you create a user pool, you can't change this setting." Not in `UpdateUserPool`. Never `AliasAttributes` — aliases let several users hold one address and resolve it as "only the last user who verified it can sign in" |
| `UsernameConfiguration` | **CREATE-TIME ONLY** | *absent* | "This configuration is immutable after you set it", and not in `UpdateUserPool` either — so a pool that omitted it cannot acquire it. Omitted here on purpose; see the next section |
| `Schema[].Required` | **CREATE-TIME ONLY** | `email` required | "You can't change required attributes after you create a user pool." `Schema` is not an `UpdateUserPool` parameter |
| `PoolName` | chosen | `quirenote-rehearsal-a54` | in `UpdateUserPool` |
| `UserPoolTier` | chosen | `ESSENTIALS` | in `UpdateUserPool`; passkeys are not in Lite |
| `DeletionProtection` | chosen | `INACTIVE` | in `UpdateUserPool`; rehearsal-only, see the deviations |
| `Policies.PasswordPolicy` | defaulted, changeable | min 8, upper + lower + number + symbol, temp password 7 days | nothing was sent for it. In `UpdateUserPool`; the real pool writes it out and adds a history, see below |
| `Policies.SignInPolicy.AllowedFirstAuthFactors` | defaulted, changeable | `["PASSWORD"]` | **passkey-first needs `WEB_AUTHN` here.** `Policies` is an `UpdateUserPool` parameter and AWS's own sample sets `["PASSWORD","EMAIL_OTP","WEB_AUTHN"]`, so this is not a create-time trap |
| `AdminCreateUserConfig` | defaulted, changeable | self-service sign-up open | in `UpdateUserPool`; see the deviations — the real pool closes it |
| `MfaConfiguration` | defaulted | `OFF` | |
| `AliasAttributes` | defaulted | *absent* | not in `UpdateUserPool`; the guide presents it as the alternative to `UsernameAttributes`, and this pool sent neither together |
| `AutoVerifiedAttributes` | defaulted | *absent* | in `UpdateUserPool`; omitted on purpose, see the deviations |

**`UsernameConfiguration` comes back absent, not defaulted.** `DescribeUserPool` reports no value for it when the create call omitted one, so the effective default cannot be read off the pool — it can only be observed by signing up twice.

## What the pool refuses, and what it does not

One pool, one app client, four `SignUp` calls, no verification mail involved. Under username attributes `SignUp` writes a UUID into `username` and the submitted address into `email`, so the column below is the address as submitted, not the resulting username.

| Address signed up with | Pool state at the time | Result |
|---|---|---|
| `rehearsal-one@…` | empty | succeeded · `UserConfirmed: false` · **no `CodeDeliveryDetails`** |
| `rehearsal-one@…` | the above, `UNCONFIRMED` | `UsernameExistsException` — "User already exists" |
| `rehearsal-one@…` | the above, `CONFIRMED` | `UsernameExistsException` — "User already exists" |
| `REHEARSAL-ONE@…` | the above, `CONFIRMED` | **succeeded — a second account, its own `sub`** |

The refusal held in both states, so there is no window in which a duplicate slips through. Observed on this pool, under the deviations below — but the rule does not depend on them: the guide states it without reference to verification, "The email address or phone number must be unique, and it must not already be in use by another user. It doesn't have to be verified."

**The case variation is not refused, and that is the finding.** With `UsernameConfiguration` omitted the pool is case sensitive: `ListUsers` ended with two accounts and `EstimatedNumberOfUsers` read `2`, one mailbox spelled two ways, each with its own `sub`. So "one account per email" does not survive the default, and a pool must send `"UsernameConfiguration": { "CaseSensitive": false }` in the create call.

Note what that flag does and does not do. Case insensitivity is a **matching** rule — Cognito "treats any variation in case as the same user" — not a rewriting one; the address is still stored in the case the user typed it. Anything reading an address back still sees the original case, which is why a writer that must produce one canonical spelling has to lower-case it itself.

The database no longer takes that on trust: `app_user_email_lower_ck` (`infra/migrations/006_email_lower.sql`) refuses an address that is not already lower-cased, so a writer either canonicalises or fails. The division is deliberate — the provider keeps the case the user typed, the database keeps the one spelling everything else joins on.

## The client, and the token validity that is not a pool setting

Access, ID and refresh validity live on the **app client**, not the pool, and are changeable at any time.

```sh
aws cognito-idp create-user-pool-client --region eu-north-1 \
  --user-pool-id "$POOL" --client-name rehearsal-client --no-generate-secret \
  --explicit-auth-flows ALLOW_USER_SRP_AUTH ALLOW_REFRESH_TOKEN_AUTH \
  --access-token-validity 60 --id-token-validity 60 --refresh-token-validity 3650 \
  --token-validity-units AccessToken=minutes,IdToken=minutes,RefreshToken=days
```

**There is no `years` unit.** `TokenValidityUnits` accepts `seconds`, `minutes`, `hours` and `days` only, and the refresh maximum is 315360000 seconds — so **3650 days is the ceiling**, and a refresh lifetime asked for in years has to be spelled in days. Access and ID cap at 86400 seconds; 60 minutes is well inside.

This client is not a template for the real one: its `--explicit-auth-flows` carries no `ALLOW_USER_AUTH`, which is the flow choice-based sign-in — passkeys included — is selected through. Nor is its refresh validity, nor its missing secret: the shipped client is **24 hours with rotation** and **confidential** — every call carries the secret or its hash, and only the relay (`infra/src/auth-relay.ts`) can read it — and the ceiling above is a fact about the product rather than a setting anything here uses.

### What rotation does, measured on the dev pool with the 60-second grace period

- **The refresh path is `GetTokensFromRefreshToken`.** The developer guide settles what the two references left open: "Refresh token rotation isn't compatible with the authentication flow REFRESH_TOKEN_AUTH … design your application to submit token-refresh requests with the GetTokensFromRefreshToken API operation". The relay (`infra/src/auth-relay.ts`) refreshes that way, with the client secret.
- **A replay outside the window is refused, and revokes nothing.** A rotated-out token answers `RefreshTokenReuseException` ("Refresh token reuse detected"), and the newest token in the same family still refreshes afterwards. So Cognito meets RFC 9700 §4.14.2 only in part: the replay is detected, but the active token is not revoked.
- **Only two tokens end a family when revoked: the live one and the sign-in's original.** After `RevokeToken` on the newest token, it and the original both answer `NotAuthorizedException`. Revoking the original ends every branch: a plain chain, a fork of the original itself, and a fork of a mid-chain token, whose newest child refreshed before the revoke and answers `NotAuthorizedException` after it. Revoking any other rotated-out token, a mid-chain one or a sibling forked inside the window, leaves the newest refreshing. So the relay keeps the original in a cookie of its own, and revokes that on a replay, at sign-out and at the next sign-in.
- **A replay inside the window succeeds, and forks the family.** It mints a second child, and from then on only the newest child refreshes; the first answers `RefreshTokenReuseException`. The window therefore saves a retried request but not two tabs racing: a browser with one cookie keeps whichever answer landed last, so the app must refresh once at a time across tabs rather than lean on the window.
- **Revocation is idempotent.** `RevokeToken` succeeds on a token already revoked and on one that was never issued. Refreshing either answers `NotAuthorizedException`.
- **With the relay's `prompt=select_account`, the managed-login session did not make a Google sign-in silent** (*Google and the managed-login session*, below).

## Four deviations this pool made, which a real one must not copy

| Deviation | Why, here | What a real pool wants |
|---|---|---|
| no `UsernameConfiguration` | to find out what omitting it does | `{ "CaseSensitive": false }`, and it cannot be added later |
| `DeletionProtection: INACTIVE` | a protected pool refuses `DeleteUserPool` with `InvalidParameterException`, and this one had to be deleted the same day | `ACTIVE` |
| no `AutoVerifiedAttributes` | nothing then sends a verification code, so no mail reached a real mailbox — visible above as the missing `CodeDeliveryDetails` | `["email"]` |
| self-service sign-up left open | `SignUp` is the only way to probe the refusal from outside | `AdminCreateUserConfig.AllowAdminCreateUserOnly: true` — "Auth model" makes registration an application, so approval calls `AdminCreateUser` |

That last row limits what was rehearsed: the refusal proved here is `SignUp`'s. In production the call that creates the identity is `AdminCreateUser`, and its behaviour on a duplicate address was not exercised.

## The pool this produced

Built as `infra/template-user.yaml`, one per environment, and held to the table above by
`infra/src/cognito-pool.test.ts` — so the three create-time-only parameters are now asserted
rather than remembered. What the template adds beyond the rehearsal's four corrections:

| Property | Value | Why it is here rather than later |
|---|---|---|
| `Policies.SignInPolicy.AllowedFirstAuthFactors` | `["PASSWORD", "WEB_AUTHN"]` | the note this file left for whoever built the real pool. Changeable, but a pool that cannot offer the factor onboarding is built around is not worth deploying |
| client `ExplicitAuthFlows` | includes `ALLOW_USER_AUTH` | the other half of the same thing — the flow a passkey is selected through |
| `WebAuthnRelyingPartyID` | the environment's apex | see below; this one is not practically reversible |
| `WebAuthnUserVerification` | `required` | a passkey with user verification already satisfies MFA, which is why `MfaConfiguration` stays `OFF` |
| `LambdaConfig.PreSignUp` | the linking trigger | `infra/src/pre-signup.ts` |
| `Policies.PasswordPolicy` | the default rule above, written out, plus `PasswordHistorySize: 1` | `UpdateUserPool` sets what a call omits to its default, so the rule is sent whole. The history refuses the temporary password as the account's own (*Password history*, below) |

**The relying party ID is the second irreversible decision, and it is not a pool parameter.**
A passkey is registered against one RP ID and no browser will offer it to another. AWS states
that creating a custom domain later "will cause passkey integration for your prefix domain to
stop working due to a mismatch in RP ID" — and a prefix domain cannot be kept as the RP ID once
managed login moves, because `<prefix>.auth.<region>.amazoncognito.com` is not a registrable
suffix of a `quirenote.com` origin. So the prefix domain is not a cheap first step toward a
custom one; it is a different road, and every passkey registered on it is lost at the turn.
The pool therefore ships with the custom domain from its first deploy: `auth.quirenote.com`
and `auth.dev.quirenote.com`, ACM certificate in **us-east-1** whatever region the pool is in,
because the domain is fronted by a CloudFront distribution Cognito builds and owns.

**And the RP ID is the apex rather than the auth host, which forecloses nothing and costs one
thing.** A relying party is matched by registrable suffix, so `quirenote.com` covers
`auth.quirenote.com` and the SPA's own origin at once, where `auth.quirenote.com` would cover only
the first and close off a native `StartWebAuthnRegistration` from the app. Each environment takes
its own apex, so which passkeys a page is OFFERED stays symmetric — a browser keys a credential to
the exact RP ID. **What is one-way is ORIGIN REACH, and that is the cost:** AWS says a passkey "can
authenticate for that domain **and subdomains**", so any origin under `quirenote.com` —
`dev.quirenote.com` included, and any future or dangling name — can ask the browser for a
production passkey, where under `auth.quirenote.com` neither host was a suffix of the other and
that was structurally impossible. Accepted knowingly; what it means in practice is that a subdomain
of the apex is part of the auth surface, and adding one is a decision about credentials as well as
about hosting. The Amplify default hostnames are the other side of it: they are live SPA origins in
`infra/template-user.yaml`'s CORS list, and THIS relying party does not reach them — a different
domain tree, so no value can cover them and `quirenote.com` at once — so a passkey ceremony run
from those URLs cannot work here.

**AWS documents this two ways, and they contradict each other.** The developer guide's
[authentication flows](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-authentication-flow-methods.html)
page calls the custom domain's FQDN what a pool "defaults to" when you "don't specify otherwise"
and adds that you "can also configure your RP ID to be any domain name not in the public suffix
list (PSL)". The API reference for `WebAuthnConfigurationType` and the CloudFormation reference for
`AWS::Cognito::UserPool` both say the opposite in terms — the RP ID "must be the fully-qualified
domain name of your custom domain" when the pool is configured for passkeys, has a custom domain,
and authenticates through managed login — which is this pool exactly. Which one the service ACCEPTS
was measured, below; the ceremony is the half that measurement does not reach, and it has to be
settled before the first passkey, because changing it strands every one already registered.

**Two things the template cannot finish**, both in `reference/DEPLOYMENT.md`: the Cloudflare
record pointing at that distribution — DNS-only, never proxied — and the fact that until it
exists the stack is green and managed login resolves nowhere.

## What the real pool answered that this one could not

Measured on the deployed dev pool, which has the `UsernameConfiguration` this one omitted.

**`AdminCreateUser` refuses a duplicate, and refuses the case variant too.** The same address
twice gives `UsernameExistsException`; the same mailbox in capitals gives
`UsernameExistsException` as well, where the rehearsal's pool accepted it and ended with two
accounts. That is the one behaviour `CaseSensitive: false` is set at creation to produce, and
it is now observed rather than inferred. It matters that the call is this one: production closes
self-service sign-up, so `SignUp` is no longer what creates an identity.

**`AdminCreateUser` with `MessageAction: SUPPRESS` and no `TemporaryPassword` has answered both
ways on the dev pool, and what separates the two is not established.** Five minutes after
CloudFormation created the pool, and after its stack had completed, such calls from the CLI
answered `InvalidParameterException`, "User is required to have a password.", and the pre sign-up
trigger ran for none of them. On a later day calls of the same shape succeeded, from the SDK and
from the CLI. One was the refused CLI call with another address, and it answered
`FORCE_CHANGE_PASSWORD`: Cognito generated a temporary password that no message carried. The calls
sent the address as `Username`, `email` and `email_verified`, and no `DesiredDeliveryMediums`. The
pool's settings were the same on both days apart from the WebAuthn relying party, which had moved
from `auth.dev.quirenote.com` to `dev.quirenote.com`.

A throwaway pool was made directly rather than through CloudFormation, with the dev pool's creation
settings and its first relying party. It answered the refused CLI call with `FORCE_CHANGE_PASSWORD`
seconds after creation, and again five minutes after. So the pool's age and its first relying party
did not reproduce the refusal. The throwaway pool had no trigger, identity provider, managed-login
branding or custom domain, all of which the dev pool had, and it ran on a later date.

AWS's reference says Cognito generates a temporary password "unless you have passwordless options
active for your user pool", and that "the exception to the requirement for a password is when your
user pool supports passwordless sign-in with email or SMS OTPs". The dev pool offers `WEB_AUTHN` and
no OTP, and generated one. The readings are on #295.

**`ForgotPassword` refuses an account in `FORCE_CHANGE_PASSWORD`.** On the same throwaway pool,
through an app client with no secret and `PreventUserExistenceErrors: LEGACY`, it answered
`NotAuthorizedException`, "User password cannot be reset in the current state.", and the account
stayed in `FORCE_CHANGE_PASSWORD`. The pool was deleted afterwards, and `DescribeUserPool`
answered `ResourceNotFoundException`.

**Alias resolution does not wait for confirmation, and `Enabled` is independent of `UserStatus`.**
On a throwaway pool carrying the same `UsernameAttributes: ["email"]` and
`UsernameConfiguration: { CaseSensitive: false }`, one `SignUp` left an account `UNCONFIRMED` under
a UUID username. `AdminGetUser` with the ADDRESS as `Username` resolved it and reported
`UserStatus: UNCONFIRMED`, `Enabled: true` — so the alias works before anybody has confirmed
anything, which is what lets approve tell a squatter's claim from a repair. `AdminDisableUser` by
the same address then succeeded, and a re-read returned `UserStatus: UNCONFIRMED`, `Enabled: false`:
**a disabled account keeps its status**, so `UserStatus` alone never says whether an account can be
signed in to. Anything deciding that has to read `Enabled`.

**The username is a UUID even for the accounts `AdminCreateUser` makes, and the address reaches
them by ALIAS.** Under `UsernameAttributes: ["email"]` the pool assigns its own username whatever
created the account, with the address only in the `email` attribute; `AdminGetUser` with the
address as `Username` returns the account anyway — alias resolution on `email`, not a username
match — and an address with no local account answers `UserNotFoundException`. So an admin call by
address reaches every LOCAL account however it was made and never a federated-only profile, which
is named for its provider and subject. Anything inferring "we created this" from the username shape
is wrong.

**`DescribeUserPool` does not report the WebAuthn settings, even when they are set.**
`WebAuthnRelyingPartyID` and `WebAuthnUserVerification` both read back `null` there. They live
behind `GetUserPoolMfaConfig`, as `WebAuthnConfiguration.RelyingPartyId` and
`.UserVerification`. Reading the wrong API makes a set value look absent — the same shape of
mistake as `UsernameConfiguration` reading back absent when omitted, and worth knowing before
anyone "fixes" a relying party that was never missing.

**The config plane does not enforce the FQDN rule two of its own reference pages state.** The dev pool
has a custom domain and authenticates through managed login, so it meets every condition under
which `WebAuthnConfigurationType` and the CloudFormation reference say the RP ID "must be" that
domain's FQDN. `SetUserPoolMfaConfig` took `RelyingPartyId: dev.quirenote.com` on it regardless,
and `GetUserPoolMfaConfig` read the value back unchanged. So the FQDN is a default rather than a
value the config plane refuses to take.

**`SetUserPoolMfaConfig` REPLACES rather than merges, and `required` does not survive an omission.**
Sending `WebAuthnConfiguration` with `RelyingPartyId` alone returned a configuration with no
`UserVerification` field at all, where the call before it had answered `required`. An absent field
is a third state rather than a quiet `preferred`: setting `preferred` EXPLICITLY is echoed back as
`"UserVerification": "preferred"`. Either way the outcome is the one that matters — the setting is
no longer `required`, which is the state the template deploys. The API reference says none of this;
every parameter is merely `Required: No`, and the "sets it to its default value" language belongs
to `UpdateUserPool`, a different call. So the read before the write is not optional — anything
touching this call echoes back the whole object.

**What that measurement does NOT settle:** accepting the string is not the same as running the
ceremony with it. The call went through the Cognito API and not CloudFormation; the dev deploy has
since carried the same value through `AWS::Cognito::UserPool` green. The ceremony has since run
against the apex too: a platform passkey registered through `StartWebAuthnRegistration` and
`CompleteWebAuthnRegistration` from a page on `dev.quirenote.com`, and the deployed app signed its
user in with it through the relay, answering the pool's `WEB_AUTHN` challenge. No passkey has been
registered through managed login against the apex, so whether managed login's own ceremony accepts
it is still open.

**A pool that allows passkeys does not offer them to a user who has none.** `InitiateAuth` with
`AuthFlow: USER_AUTH` against a password-only user answers `SELECT_CHALLENGE` with
`AvailableChallenges: ["PASSWORD_SRP", "PASSWORD"]` — no `WEB_AUTHN`, despite the pool carrying
it in `AllowedFirstAuthFactors`. The list is per USER, not per pool: a passkey becomes available
once one is registered, and registration takes an access token, so it follows a first sign-in
rather than preceding it. Passkey-first onboarding is therefore an ordering of steps after an
invitation, not a pool setting.

**`AdminGetUserAuthFactors` lists what a user holds, not what it can use.** On the dev pool every
user's `ConfiguredUserAuthFactors` carries `EMAIL_OTP`, though `AllowedFirstAuthFactors` offers no
OTP, and an invited user still `FORCE_CHANGE_PASSWORD`, its temporary password long expired, lists
`PASSWORD` like a user who set one. So `GET /me/account`'s `passwordSet` reads `PASSWORD` with the user's
status, `CONFIRMED` (*Cloud target*).

**An address with no account gets an answer keyed on the address, and it repeats.** With
`PreventUserExistenceErrors` on, `/auth/start` with `PREFERRED_CHALLENGE=WEB_AUTHN` on invented
addresses answered one of three things:
- `SELECT_CHALLENGE` with `["PASSWORD_SRP", "PASSWORD"]`, the password-only user's answer above;
- a `WEB_AUTHN` challenge whose `AvailableChallenges` adds `WEB_AUTHN`, with
  `CREDENTIAL_REQUEST_OPTIONS` carrying `rpId: dev.quirenote.com`, `userVerification: required` and
  one to three invented credentials;
- `PasswordResetRequiredException`, which the relay answers as a wrong password, `401
  not_authorized` (*Auth model*).

Each invented address kept its answer on every repeat: the same challenge, the same credential ids
and the same count. Only the challenge nonce and the order inside each credential's `transports`
changed, and the nonce changes for a real account too. So repeated
submissions do not tell an invented address from a real one, and the app must treat a passkey
challenge as possibly invented: the sheet opens, finds no credential, and ends as a passkey sign-in
that did not finish.

With `PASSWORD_SRP` preferred, an invented address answers `PASSWORD_VERIFIER` with the same
parameter names as a real account, including a UUID-shaped `USER_ID_FOR_SRP`, so only the verifier's
answer can refuse it.

With `WEB_AUTHN` preferred, a real account with one platform passkey repeats its answer as an
invented address does: the same credential ids each time, and, like an invented address's, parameters
holding `CREDENTIAL_REQUEST_OPTIONS` alone, with no `USERNAME`. It was offered two credentials in
`allowCredentials`, though `ListWebAuthnCredentials` lists one, and two is inside the invented range
of one to three, so the offered count neither tells a real account from an invented one nor gives its
passkey count. The invented credentials differ in what `transports` holds: theirs include `hybrid`
and change order between repeats, where the real account's two carry `internal` alone, one entry
with no order to change. Whether a real credential with several transports keeps its order, and so
whether `transports` separates the two for other kinds of authenticator, is not measured.

**An address with no account is locked out exactly as a real one is.** AWS locks a user out for one
second after five failed passwords, doubling with each further failure up to about 15 minutes, and
an attempt made during a lockout neither counts nor lengthens it ("Lockout behavior for failed
sign-in attempts", in the developer guide's *Authentication*). The exception is
`NotAuthorizedException` either way: only the message tells the lockout from a wrong password. Two
subjects each took ten wrong passwords back to back, then an eleventh try. Each attempt was the
app's own: `InitiateAuth` `USER_AUTH` preferring `PASSWORD_SRP`, then `RespondToAuthChallenge`
`PASSWORD_VERIFIER` with a claim from `src/auth/srp.ts`. The subjects were an invented address and a
throwaway user, made by `AdminCreateUser` with `SUPPRESS` and given a permanent password. The user
was deleted afterwards, and `AdminGetUser` then answered `UserNotFoundException`. Both answered
alike, attempt by attempt:

| Attempt | Refused by | Real account | Invented address |
|---|---|---|---|
| each of 1–5 | `RespondToAuthChallenge` | `NotAuthorizedException`, "Incorrect username or password." | `NotAuthorizedException`, "Incorrect username or password." |
| each of 6–10 | `InitiateAuth` | `NotAuthorizedException`, "Password attempts exceeded" | `NotAuthorizedException`, "Password attempts exceeded" |
| 11: the right password, and a new wrong one for the invented address | `InitiateAuth` | `NotAuthorizedException`, "Password attempts exceeded" | `NotAuthorizedException`, "Password attempts exceeded" |

So the lockout refuses the START, before any password is checked, and refuses the right password for
as long as it lasts. It does not refuse a start preferring `WEB_AUTHN`. A second throwaway user and
five invented addresses each took five wrong passwords back to back. Each then answered the address
step with the challenge it gave before failing: `SELECT_CHALLENGE`, or for two invented addresses a
`WEB_AUTHN` challenge. A sixth invented address answers `PasswordResetRequiredException` to every
start, `PASSWORD_SRP` included, so it never reaches a password and has no lockout to meet. Nor does
the lockout refuse an account WITH a passkey there. A third throwaway user was given a platform
passkey through `StartWebAuthnRegistration` and `CompleteWebAuthnRegistration`, then took eight
wrong passwords with each lockout waited out. Its `WEB_AUTHN` start answered a `WEB_AUTHN` challenge
offering its one credential before any failure, and again just before and just after a
`PASSWORD_SRP` start that met "Password attempts exceeded". The lockout therefore says nothing of
whether an address has an account, and the relay answers it 429 (*Auth model*).

**The lockout guards the password alone: a passkey still signs a locked-out account in, and the
running lockout outlives that sign-in.** A fourth throwaway user was given a platform passkey the
same way, then failed fourteen passwords with each lockout waited out, and a `PASSWORD_SRP` start
met "Password attempts exceeded". It then signed in through the deployed app on `dev.quirenote.com`:
the address step's `/auth/start` and the passkey's `/auth/respond` both answered 200, and the app
went on to `/`. Straight after, `PASSWORD_SRP` with the RIGHT password still met "Password attempts
exceeded", so a passkey sign-in does not end the running lockout period. Whether it resets the
failure count, which sets the next period's length, is not measured: AWS names only a successful
sign-in after a period expires, or fifteen minutes with no attempt.

**The password answers the address step's session, so a sign-in needs one start.** The dev
client's `AuthSessionValidity` is 3 minutes and `PreventUserExistenceErrors` is `ENABLED`. The
subject was a throwaway user, made by `AdminCreateUser` with `SUPPRESS` and given a permanent
password, then a platform passkey through `StartWebAuthnRegistration` and
`CompleteWebAuthnRegistration`. Each call carried the client's `SECRET_HASH`, and each claim came
from `src/auth/srp.ts`. The user was deleted afterwards, and `AdminGetUser` then answered
`UserNotFoundException`. Five calls:

1. **A password-only account.** `InitiateAuth` `USER_AUTH` with `PREFERRED_CHALLENGE=WEB_AUTHN`
   answered `SELECT_CHALLENGE`, with no parameters and `AvailableChallenges: ["PASSWORD_SRP",
   "PASSWORD"]`. Then `RespondToAuthChallenge` `SELECT_CHALLENGE` with `USERNAME` (the address),
   `ANSWER=PASSWORD_SRP` and `SRP_A` answered `PASSWORD_VERIFIER`, with `SALT`, `SECRET_BLOCK`,
   `SRP_B`, `USERNAME` and `USER_ID_FOR_SRP`. Its answer with the right password returned tokens.
2. **An expired session.** The same `SELECT_CHALLENGE` answer, sent 190 seconds after the start,
   answered `NotAuthorizedException`, "Invalid session for the user, session is expired.". The
   selection checks no password: a wrong one is refused only one call later, at
   `PASSWORD_VERIFIER`, with "Incorrect username or password.". So the relay's `401
   not_authorized` on the selection means the session ran out.
3. **Addresses with no account.** Three invented addresses that answered `SELECT_CHALLENGE` took
   the same answer to `PASSWORD_VERIFIER`, with the same parameter names. Only the verifier refused
   them, with "Incorrect username or password.". Three that answered an invented `WEB_AUTHN`
   challenge did the same on that challenge's session. Answering the held session therefore tells
   an invented address from a real one no more than a fresh start does.
4. **A locked-out account.** Five wrong passwords over this chain were refused at the verifier.
   The sixth attempt's start still answered (a `WEB_AUTHN` challenge, the user holding a passkey by
   then), and the lockout came at the selection: `NotAuthorizedException`, "Password attempts
   exceeded". The relay answers that 429 on `/auth/respond` as on `/auth/start` (*Auth model*). The
   right password, once the account was locked out again, met the same answer at the selection.
5. **A passkey challenge's session.** With the passkey registered, the `WEB_AUTHN`-preferring
   start answered a `WEB_AUTHN` challenge. `SELECT_CHALLENGE` with `ANSWER=PASSWORD_SRP` on that
   session answered `PASSWORD_VERIFIER`, and the right password returned tokens. So the password
   can answer a passkey step's session too, as long as no credential has answered it.

**The first sign-in answers `NEW_PASSWORD_REQUIRED` after the verifier, and the answer names the
user nowhere.** A throwaway user made by `AdminCreateUser` with `SUPPRESS` and a `TemporaryPassword`
(`FORCE_CHANGE_PASSWORD`) signed in through the app on localhost and the dev relay. Its address led
to the password step, and the temporary password's `PASSWORD_VERIFIER` answered
`NEW_PASSWORD_REQUIRED` with two parameters, `requiredAttributes` (`[]`) and `userAttributes` (the
address and `email_verified`): no `USER_ID_FOR_SRP` and no `AvailableChallenges`. So the answer to
it names the user as the verifier did, by the start's `USER_ID_FOR_SRP`, and the relay's hash is
over that name. A new password the default policy refuses answered `InvalidPasswordException`,
which the relay gives as `400 invalid_password`. **The temporary password itself was taken as the
new one:** the answer carried tokens, and the account turned permanent with the password it was
invited with. That pool had no password history; under a history of 1 the same answer is refused
(*Password history*, below). `admin-set-user-password --no-permanent` puts an account back into
`FORCE_CHANGE_PASSWORD`, so the same user walks the first sign-in again.

**The token-authorized passkey calls answer a page on any origin.** Cognito's endpoint answers the
preflight with `Access-Control-Allow-Origin: *` for `content-type`, `x-amz-target` and
`cache-control`. With the same user's access token, `ListWebAuthnCredentials` (`MaxResults: 1`)
answered `{"Credentials":[]}`, and `StartWebAuthnRegistration` from `localhost` answered
`CredentialCreationOptions` for `rp.id` `dev.quirenote.com`, with `residentKey` and
`userVerification` both `required` and no `excludeCredentials`. The browser then refused the
ceremony, the relying party not being the page's host, so no credential was made there. A
credential the page forged answered `CompleteWebAuthnRegistration` with `InvalidParameterException`,
"Credential data is not valid". The user was deleted afterwards, and `AdminGetUser` answered
`UserNotFoundException`.

**Made from a server, the same calls register a passkey the next sign-in uses.** With a
throwaway user's access token, `StartWebAuthnRegistration` from Node, with no page involved,
answered options for `rp.id` `dev.quirenote.com`. A focused page on `https://dev.quirenote.com`
made the credential from them, and `CompleteWebAuthnRegistration` from Node took it.
`ListWebAuthnCredentials` then listed it, and the next sign-in at `dev.quirenote.com` opened the
passkey sheet and signed in. The origin travels inside `clientDataJSON`, which the browser builds,
and Cognito does not ask who carried it. So the relay can make these calls
(`infra/src/auth-relay.ts`).

**`DeleteUser` refuses an ID token.** The ID token `/auth/respond` handed the page, given to
`aws cognito-idp delete-user --access-token`, answered `NotAuthorizedException`, "Invalid Access
Token", and `AdminGetUser` still found the user, confirmed and enabled.

## Password history, rehearsed on a second throwaway pool

AWS does not say whether a temporary password counts in `PasswordPolicy.PasswordHistorySize`. The
developer guide words the setting as preventing "a user from resetting their password to a new
password that matches their current password or any of up to 23 additional previous passwords". So
it was measured before the template carried it. Both deployed pools read back through
`DescribeUserPool` first: `ESSENTIALS`, minimum 8, upper, lower, number and symbol, a temporary
password valid 7 days, and no history, which `PasswordPolicyType` says "isn't displayed in
DescribeUserPool responses when you set this value to 0 or don't provide it".

The throwaway pool copied that: `ESSENTIALS`, `UsernameAttributes: ["email"]`,
`CaseSensitive: false`, admin-only creation, the same policy with no history, and an app client
with no secret offering `ALLOW_USER_AUTH` and `ALLOW_USER_SRP_AUTH`. Each account was made by
`AdminCreateUser` with `SUPPRESS` and a random `TemporaryPassword`. Each first sign-in walked the
app's own path: `InitiateAuth` `USER_AUTH` preferring `PASSWORD_SRP`, `PASSWORD_VERIFIER` with a
claim from `src/auth/srp.ts`, then `NEW_PASSWORD_REQUIRED`. Between the first account and the
second, `UpdateUserPool` sent the same policy with `PasswordHistorySize: 1`, and `DescribeUserPool`
read it back.

| Account | History | `NEW_PASSWORD` | Answer | Status after |
|---|---|---|---|---|
| A | none | its temporary password | tokens | `CONFIRMED` |
| B, invited after the update | 1 | its temporary password | `PasswordHistoryPolicyViolationException`, "Password has previously been used" | `FORCE_CHANGE_PASSWORD` |
| B | 1 | the same, from a fresh sign-in | the same | |
| B | 1 | a password too short | `InvalidPasswordException`, "Password does not conform to policy: Password not long enough" | |
| B | 1 | a new password the policy accepts | tokens | `CONFIRMED` |
| C, invited before the update | 1 | its temporary password | `PasswordHistoryPolicyViolationException`, "Password has previously been used" | `FORCE_CHANGE_PASSWORD` |

**The temporary password counts in the history.** Under a history of 1 the first sign-in refuses
it, and the refusal leaves the account in `FORCE_CHANGE_PASSWORD`, so the step can be answered
again. A weak password is still `InvalidPasswordException`, so the exception tells the two refusals
apart. **It counts for an invitation already out:** C was invited before the history was switched
on and refused after.

**A history of 1 is the current password alone.** With its own password, B called `ChangePassword`
twice. Its current password answered `PasswordHistoryPolicyViolationException`, and the temporary
password, one before it, was accepted. So the count includes the current password, as the guide's
wording has it, and a history of 1 refuses the temporary password while it is the current one: at
the first sign-in.

The pool was deleted afterwards, and `DescribeUserPool` answered `ResourceNotFoundException`.

## Google and the managed-login session, measured on the dev pool

AWS's refresh-token page says both that managed-login sessions "are set in a browser cookie and are
valid for one hour" and that they "don't expire automatically, your user can re-authenticate with a
session cookie, with no additional prompt for credentials"; the managed-login page sides with the
hour. Either would decide whether a Google sign-in past the twenty-four-hour refresh token asks for
anything — if Cognito reused the session for a federated authorize. Whether it does was measured on
the dev pool with Google enabled, in a real browser, through the relay's `POST /auth/google/begin`,
which names `identity_provider=Google` and sends `prompt=select_account`. In order:

| Before the authorize | Where it led | Outcome |
|---|---|---|
| no local account for the Google address | Google's account chooser | the trigger refused; `/sign-in` said «Вхід через Google не завершено.»; the pool held no new user |
| the address approved through `POST /admin/users/{id}/approve`, then a sign-out through Cognito's `/logout` | Google's account chooser | signed in; the Google identity is on the approved local account (`identities`, `primary: false`), and there is no second profile |
| that Google sign-in, earlier and with no sign-out between | Google's account chooser | signed in on the pick |
| a sign-out through Cognito's `/logout` | Google's account chooser | |

**None of the four authorizes was a silent redirect.** Each landed on Google's chooser with
`prompt=select_account` in its URL, managed login's own page never the landing. On the one that
followed a Google sign-in with no sign-out, inside the lifetime either page gives, Cognito still
sent the browser to Google. So past the bound, this path's authorize should still reach Google's
chooser rather than return a code silently; what the chooser asks is Google's — with a live Google
session, which account, and no credentials.

**The first Google sign-in to an approved account linked rather than duplicated.** The trigger's
`AdminLinkProviderForUser` put the Google identity on the account the approval created, and that
same sign-in completed.

Not measured: whether Cognito reuses its session for an authorize without `prompt`, which the relay
never makes — and so what `/logout` cleared, since the sign-in after it asked as the one before it
did. The readings are on #273.

## Three refusals, none of them metered

AWS does not say whether a refused sign-up counts. The
[pricing page](https://aws.amazon.com/cognito/pricing/) counts a user when "customers’ application
generates an identity operation for that user, like administrative creation or update, sign-up,
sign-in, …", and the
[pre sign-up trigger page](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-lambda-pre-sign-up.html)
says: "Immediately before Amazon Cognito completes creation of a new local or federated user, it
activates the pre sign-up Lambda function." So it was measured on Essentials pools in eu-north-1,
against Cost Explorer's daily Amazon Cognito usage grouped by usage type, where the only type with
rows was `EUN1-CognitoEssentialsMAU`.

One day carried three kinds of refusal, each attempt with its own email address:

| Refusal | Pool | Answer |
|---|---|---|
| `SignUp`, refused by a pre-sign-up trigger that always throws | a throwaway pool | `UserLambdaValidationException`, "PreSignUp failed with error …" |
| `SignUp`, refused by `AllowAdminCreateUserOnly` | a second throwaway pool | `NotAuthorizedException`, "SignUp is not permitted for this user pool" |
| a first Google sign-in, from an address with no account there | dev | a redirect whose `error_description` carries the deployed trigger's registration message, and one error on that trigger's Lambda metrics |

None of them created a user. The first pool held none afterwards, the second only one made by
`AdminCreateUser` beside the refusals, and the dev pool's users were the same after the Google
attempt as before it.

**None of the three is metered.** The day's row equalled the users `AdminCreateUser` created that
day. Every earlier day's row had equalled its own day's creations by `SignUp` and
`AdminCreateUser`, users deleted the same day among them. So the creations account for the whole
row, and the refusals added nothing to it. The readings are on #61.

The two throwaway pools and their app clients, with the first pool's trigger, its role and its
invoke permission, were one CloudFormation stack, deleted afterwards. `DescribeUserPool` answered
`ResourceNotFoundException` for both pools.
