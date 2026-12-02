import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { isScalar, parseDocument, visit, type Document, type Node } from 'yaml';
import { REPO } from '../../src/repo-root';
import { DEADLINE_SECONDS, RUN_TIMEOUT_SECONDS } from './archive-operations';
import { NO_BACKUP_HOURS } from './backup-age';
import { INZHUR_CHECK_FROM, NBU_RATE_SET_BY } from './dates';
import { CLAIM_WINDOW_SECONDS } from './mutations';
import { RATE_FETCH_TIMEOUT_MS } from './official-rate';
import { FREE_TIER_USERS } from './pool-usage';
import { envVars, grantAt, intrinsicAt } from './template-intrinsic';

// The archive is provider data shared by every environment and user data is not, so the
// split is two templates: one archive stack, one user stack deployed once per
// environment. What this file guards is the half no test can reach from inside a handler
// — the templates themselves, and the workflow that chooses which stack a branch
// deploys. [*Cloud target*]
//
// Only `errors` is asserted, never `warnings`: every intrinsic tag is unresolved to a
// YAML parser, so a healthy template warns once per `!GetAtt`/`!Sub`/`!If`.
// `!GetAtt UserCluster.Endpoint` arrives through `toJS()` as the plain string
// 'UserCluster.Endpoint' — a pinned literal reads identically — so where the tag is what
// matters the assertion goes through `intrinsicAt`, which reads the document node.

type Resource = {
  Type: string;
  Condition?: string;
  DeletionPolicy?: string;
  UpdateReplacePolicy?: string;
  Properties?: {
    Handler?: string;
    Timeout?: number;
    DeletionProtectionEnabled?: boolean;
    Environment?: { Variables?: Record<string, string> };
    Tags?: { Key: string; Value: unknown }[];
    Policies?: unknown;
    Namespace?: string;
    MetricName?: string;
    Dimensions?: { Name: string; Value: unknown }[];
    FilterPattern?: string;
    MetricTransformations?: {
      MetricNamespace?: string;
      MetricName?: string;
      MetricValue?: string;
      Dimensions?: { Key: string; Value: unknown }[];
    }[];
    Threshold?: number;
    EvaluationPeriods?: number;
    Period?: number;
    Metrics?: unknown;
    Statistic?: string;
    ComparisonOperator?: string;
    TreatMissingData?: string;
    AlarmActions?: unknown;
    AlarmDescription?: string;
    Roles?: unknown[];
    AssumeRolePolicyDocument?: unknown;
    ScheduleExpression?: string;
    ScheduleExpressionTimezone?: string;
    FlexibleTimeWindow?: { Mode?: string };
  };
};

type Template = {
  Description?: string;
  Parameters?: Record<string, { Type: string; AllowedValues?: string[] }>;
  Conditions?: Record<string, unknown>;
  Transform?: string | string[];
  Globals?: { Function?: Record<string, unknown> };
  Resources: Record<string, Resource>;
  Outputs?: Record<string, unknown>;
};

const templateDoc = (name: string, options?: Parameters<typeof parseDocument>[1]) =>
  parseDocument(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'), options);

const archiveDoc = templateDoc('template.yaml');
const userDoc = templateDoc('template-user.yaml');

const archive = archiveDoc.toJS() as Template;
const user = userDoc.toJS() as Template;

/** A name the archive's `FunctionName` output really carried: SAM generates the suffix. */
const CAPTURE_NAME = 'quirenote-backend-CaptureFunction-Bay7ThpWrGtq';

const resources = (t: Template) => Object.entries(t.Resources);
const idsOfType = (t: Template, type: string) =>
  resources(t)
    .filter(([, r]) => r.Type === type)
    .map(([id]) => id);
const handlers = (t: Template) =>
  resources(t)
    .map(([, r]) => r.Properties?.Handler)
    .filter((h): h is string => h !== undefined);

/** What one IAM role carries ON ITSELF — the shape all three schedulers share.
 *
 *  A grant found by its action says which function a role may invoke; it cannot say nothing was
 *  added beside it. EVERY POLICY AND THE MANAGED ONES, not `Policies[0]`.
 *
 *  ON ITSELF IS THE LIMIT, and two doors are outside it: a standalone `AWS::IAM::Policy` naming
 *  the role in `Roles` grants it from another resource entirely, and `AssumeRolePolicyDocument`
 *  says who may assume it rather than what it reaches. Both are read under "what reaches a role
 *  besides its own policies". */
const roleGrants = (t: Template, id: string) => {
  const properties = t.Resources[id].Properties as {
    Policies?: { PolicyDocument: { Statement: { Action?: unknown }[] } }[];
    ManagedPolicyArns?: unknown[];
  };
  return {
    statements: (properties.Policies ?? []).flatMap((p) => p.PolicyDocument.Statement),
    managed: properties.ManagedPolicyArns ?? [],
  };
};

/** Every statement of one FUNCTION's inline policies — the other shape, with no `PolicyDocument`
 *  between the policy and its statements.
 *
 *  COUNTED WHERE A TEST CLAIMS COMPLETENESS: a grant is found by its actions, and a statement
 *  carrying none that anybody asserts is invisible to every assertion in the file. */
const inlineStatements = (t: Template, id: string) =>
  (t.Resources[id].Properties?.Policies as { Statement: { Action?: unknown }[] }[]).flatMap(
    (p) => p.Statement,
  );

const stackDocs: [Document, Template][] = [
  [archiveDoc, archive],
  [userDoc, user],
];

/** The resource an ARN property names, held to `!GetAtt <Id>.Arn`: a literal reads the same after
 *  `toJS()`, and a `!Ref` gives a queue's URL or a role's name. */
const idFromArn = (doc: Document, ...path: (string | number)[]) => {
  const { tag, value } = intrinsicAt(doc, ...path);
  const at = path.join('.');
  expect([at, tag, value]).toEqual([at, '!GetAtt', expect.stringMatching(/\.Arn$/)]);
  return String(value).replace(/\.Arn$/, '');
};

const CLUSTER = 'AWS::DSQL::Cluster';

type Env = 'dev' | 'prod';
const ENVS: Env[] = ['dev', 'prod'];

/** The permissions boundary every role a stack creates carries, and that environment's execution
 *  role requires: ONE PER ENVIRONMENT, the archive being dev's to deploy. A `!Sub` of the pseudo
 *  parameters, the account id staying out of a public repository; each policy is made by hand
 *  from its file under `infra/iam/`, as is each execution role. */
const BOUNDARY = {
  archive: 'arn:${AWS::Partition}:iam::${AWS::AccountId}:policy/quirenote-backend-boundary-dev',
  user: 'arn:${AWS::Partition}:iam::${AWS::AccountId}:policy/quirenote-backend-boundary-${Environment}',
};
const boundaryFile = (env: Env) => join(REPO, `infra/iam/quirenote-backend-boundary-${env}.json`);
const execRoleFile = (env: Env) => join(REPO, `infra/iam/quirenote-backend-cfn-exec-${env}.json`);

/** The templates an environment's execution role deploys. */
const deployed = (env: Env): ['archive' | 'user', Document, Template][] =>
  env === 'dev'
    ? [
        ['archive', archiveDoc, archive],
        ['user', userDoc, user],
      ]
    : [['user', userDoc, user]];

/** Whether a resource renders in an environment. THROWS on a condition it does not know: a new one
 *  would otherwise count for both, or for neither, silently. */
const inEnv = (env: Env, where: string, r: Resource) => {
  if (r.Condition === undefined) return true;
  if (r.Condition === 'IsProd') return env === 'prod';
  if (r.Condition === 'IsDev') return env === 'dev';
  if (r.Condition === 'HasGoogle' || r.Condition === 'IsRegistrationOpen') return true;
  throw new Error(`${where}: a condition this test cannot place: ${r.Condition}`);
};

/** Every resource an environment gets, each with its document. */
const resourcesIn = (env: Env) =>
  deployed(env).flatMap(([name, doc, t]) =>
    resources(t)
      .filter(([id, r]) => inEnv(env, `${name} ${id}`, r))
      .map(([id, r]) => ({ name, doc, t, id, r })),
  );

/** `capture.ts` is read through this, so a commented-out copy of the DDL cannot stand in for a
 *  deleted table.
 *
 *  Copied SIGNATURE AND ALL rather than imported — the house idiom is a guard that stands
 *  alone, and a copy that drifts in shape cannot be folded back if they are ever pooled. */
function stripTs(source: string, file: string): string {
  const sf = ts.createSourceFile(
    file,
    source,
    // Parsed JSDoc puts a comment's own tokens in the walk: a `//` inside a JSDoc type is then
    // cut on its own, and the rest of the block is left.
    { languageVersion: ts.ScriptTarget.Latest, jsDocParsingMode: ts.JSDocParsingMode.ParseNone },
    true,
  );
  // Not in the public typings; typescript-estree reads the same field and throws on it too.
  const [error] = (sf as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics;
  if (error) {
    const why = ts.flattenDiagnosticMessageText(error.messageText, ' ');
    throw new Error(`${file} does not parse: ${why}`);
  }
  const cuts: [number, number][] = [];
  // Returns nothing: a truthy return stops TypeScript's iteration.
  const cut = (pos: number, end: number) => {
    cuts.push([pos, end]);
  };
  // Every comment is trivia before some token; JSX text is a token, never trivia.
  const visit = (node: ts.Node): void => {
    if (!ts.isTokenKind(node.kind)) return node.getChildren(sf).forEach(visit);
    if (node.kind === ts.SyntaxKind.JsxText) return;
    ts.forEachTrailingCommentRange(source, node.pos, cut);
    ts.forEachLeadingCommentRange(source, node.pos, cut);
  };
  visit(sf);
  let out = '';
  let at = 0;
  for (const [pos, end] of cuts) {
    // At position 0 the leading scan starts collecting at once and repeats the trailing scan.
    if (pos < at) continue;
    out += source.slice(at, pos) + source.slice(pos, end).replace(/[^\r\n\u2028\u2029]/g, '');
    at = end;
  }
  return out + source.slice(at);
}

describe('the archive stack holds the archive and nothing else', () => {
  it('parses as a template — errors only, because the intrinsics are all warnings', () => {
    expect(archiveDoc.errors).toEqual([]);
    expect(archive.Resources).toBeDefined();
  });

  // THE STACK Description IS A PROPERTY, not a comment: it is what an operator reads in the
  // CloudFormation console beside the resources it describes, and the deployed stack changes
  // with it. `price_observation` is created by `ensureSchema` in the function THIS stack deploys,
  // and its per-source count published by a filter in this same template, so a Description
  // deferring that schema sends someone hunting for those rows to the wrong place — or stops
  // them looking.
  //
  // WHAT IT DOES NOT DO: judge the prose. The affirmative half pins the TABLE'S NAME, which the
  // deferring text never carried — `/observation/` alone matched it, "the observation schema is
  // deferred" — and the blacklist names only the two wordings that denied it, so a third
  // phrasing would pass the blacklist.
  it('does not defer a schema this stack writes and measures', () => {
    // capture.ts and NOT migrations/002_price_observation.sql: no runner applies the archive's
    // migration files, and their guard checks only what ensureSchema creates (infra/README.md), so
    // a guard anchored there stays green with the deployed table gone. `[\s\S]` and not `.`, which
    // excludes \r on CRLF.
    expect(
      stripTs(readFileSync(new URL('./capture.ts', import.meta.url), 'utf8'), './capture.ts'),
    ).toMatch(
      /CREATE TABLE IF NOT EXISTS price_observation \([\s\S]*?PRIMARY KEY \(as_of, instrument_ref, basis, source\)/,
    );
    // Dimensioned, not merely present: the comment above cites a PER-SOURCE count, and dropping
    // the dimension is what makes Inzhur's daily rows fill NBU's weekend zeros.
    const [observations] =
      archive.Resources.ObservationsWrittenMetricFilter.Properties?.MetricTransformations ?? [];
    expect(observations?.MetricName).toBe('ObservationsWritten');
    expect(observations?.Dimensions).toEqual([{ Key: 'source', Value: '$.source' }]);
    expect(archive.Description).toMatch(/price_observation/);
    expect(archive.Description).not.toMatch(/observation schema is deferred|raw payloads only/i);
  });

  // The console shows the Description and no way to follow it: a path that stopped resolving is
  // a reader sent nowhere, and nothing else in the repo would go red.
  it('points at a design document that is here', () => {
    // ANCHORED AT A PATH BOUNDARY, or a pointer under a prefix is TRUNCATED rather than missed:
    // `infra/docs/role-deploy.md`, the spelling template-user.yaml uses, matched from its `docs/`
    // and reddened this test against `docs/role-deploy.md`, a path nobody wrote.
    const cited = archive.Description?.match(/(?<![\w/-])[\w/-]*docs\/[\w./-]+\.md/g) ?? [];
    // A COUNT WOULD BE THE WRONG GUARD: a second pointer is an improvement, not a regression,
    // and this test is about paths that stopped resolving. It forbids the empty sweep only.
    expect(cited.length).toBeGreaterThan(0);
    for (const file of cited) {
      expect([file, existsSync(join(REPO, file))]).toEqual([file, true]);
    }
  });

  // A LITERAL ON THE RESOURCE, so an edit to the address is a change the deploy lands. The value is
  // the offer page the dealer quote is read from, the feed being refused (*External sources*).
  it('hands its capture the feed address as a literal', () => {
    expect(intrinsicAt(archiveDoc, ...envVars('CaptureFunction'), 'FEED_URL')).toEqual({
      tag: undefined,
      value: 'https://www.inzhur.reit/offer/ovdp',
    });
  });

  // An ALLOW-list, as the user stack's is: a raw function or a state machine would run under a role
  // no test here reads.
  it('uses only the resource types the archive and its capture need', () => {
    const allowed = new Set([
      CLUSTER,
      'AWS::Serverless::Function',
      'AWS::Logs::LogGroup',
      'AWS::SQS::Queue',
      'AWS::Scheduler::Schedule',
      'AWS::IAM::Role',
      'AWS::Logs::MetricFilter',
      'AWS::CloudWatch::Alarm',
      // The one custom resource, by its own type name: a second provider arrives unlisted.
      'Custom::ArchiveReaderGrant',
    ]);
    for (const [id, r] of resources(archive)) expect([id, allowed.has(r.Type)]).toEqual([id, true]);
  });

  it('declares exactly one cluster, and it is the archive', () => {
    expect(idsOfType(archive, CLUSTER)).toEqual(['PriceCluster']);
  });

  it('keeps that cluster retained and deletion-protected', () => {
    const cluster = archive.Resources.PriceCluster;
    expect(cluster.DeletionPolicy).toBe('Retain');
    expect(cluster.UpdateReplacePolicy).toBe('Retain');
    expect(cluster.Properties?.DeletionProtectionEnabled).toBe(true);
  });

  it('no longer ships the migration handler, nor names it in an output', () => {
    expect(handlers(archive)).not.toContain('migrate.handler');
    expect(Object.keys(archive.Outputs ?? {})).not.toContain('MigrateFunctionName');
  });

  it('lets its capture reach the archive, the vault and the alert channel, as themselves', () => {
    const capture = ['Resources', 'CaptureFunction', 'Properties', 'Policies', 0, 'Statement'];
    expect(inlineStatements(archive, 'CaptureFunction')).toHaveLength(3);
    expect(grantAt(archiveDoc, capture, 'dsql:DbConnectAdmin')).toEqual({
      tag: '!GetAtt',
      value: 'PriceCluster.ResourceArn',
    });
    expect(grantAt(archiveDoc, capture, 'backup:ListRecoveryPointsByBackupVault')).toEqual({
      tag: '!Sub',
      value:
        'arn:${AWS::Partition}:backup:${AWS::Region}:${AWS::AccountId}:backup-vault:quirenote-backups',
    });
    expect(
      grantAt(archiveDoc, capture, [
        'notifications:ListNotificationConfigurations',
        'notifications:ListChannels',
      ]),
    ).toEqual({ tag: undefined, value: '*' });
  });

  it('lets its scheduler invoke that capture, dead-letter what it cannot deliver, and nothing else', () => {
    const statements = [
      'Resources',
      'SchedulerRole',
      'Properties',
      'Policies',
      0,
      'PolicyDocument',
      'Statement',
    ];
    expect(grantAt(archiveDoc, statements, 'lambda:InvokeFunction')).toEqual({
      tag: '!GetAtt',
      value: 'CaptureFunction.Arn',
    });
    expect(grantAt(archiveDoc, statements, 'sqs:SendMessage')).toEqual({
      tag: '!GetAtt',
      value: 'CaptureDlq.Arn',
    });
    expect(roleGrants(archive, 'SchedulerRole')).toEqual({
      statements: [
        expect.objectContaining({ Action: 'lambda:InvokeFunction' }),
        expect.objectContaining({ Action: 'sqs:SendMessage' }),
      ],
      managed: [],
    });
  });

  // A run after Inzhur's day changes stamps the next day's price with its own date, so every attempt
  // ends before it: Scheduler's delivery retries hand a firing over up to their event age late, and
  // Lambda starts no attempt on an event older than its age cap, throttled or not, where its default
  // is six hours (lambda/latest/dg/invocation-async-error-handling.html). Kyiv's clock, Inzhur's.
  it('ends every capture, its retries spent, before Inzhur’s day changes, on Kyiv’s clock', () => {
    const schedule = archive.Resources.CaptureSchedule.Properties;
    expect(schedule?.ScheduleExpressionTimezone).toBe('Europe/Kyiv');
    expect(schedule?.FlexibleTimeWindow).toEqual({ Mode: 'OFF' });
    const fn = archive.Resources.CaptureFunction.Properties as {
      Timeout?: number;
      EventInvokeConfig?: Record<string, unknown>;
    };
    const timeout = Number(fn.Timeout ?? archive.Globals?.Function?.Timeout);
    expect(timeout).toBeGreaterThan(0);
    const delivery = Number(
      (schedule as { Target?: { RetryPolicy?: { MaximumEventAgeInSeconds?: number } } }).Target
        ?.RetryPolicy?.MaximumEventAgeInSeconds,
    );
    expect(delivery).toBeGreaterThan(0);
    // A destination would add a policy no test here counts; a dropped event goes to the DLQ instead.
    expect(Object.keys(fn.EventInvokeConfig ?? {}).sort()).toEqual([
      'MaximumEventAgeInSeconds',
      'MaximumRetryAttempts',
    ]);
    const age = Number(fn.EventInvokeConfig?.MaximumEventAgeInSeconds);
    expect(age).toBeGreaterThanOrEqual(60);
    expect(fn.EventInvokeConfig?.MaximumRetryAttempts).toBe(2);
    // Lambda's Init phase runs outside the function's timeout, and takes up to ten seconds.
    const INIT_ALLOWANCE = 20;
    // The cap still lets both retries after a function error start: each attempt up to the
    // timeout, the retries a minute and then two minutes after.
    const RETRY_WAITS_SECONDS = (1 + 2) * 60;
    expect(age).toBeGreaterThanOrEqual(2 * (INIT_ALLOWANCE + timeout) + RETRY_WAITS_SECONDS);
    const cron = /^cron\((\d+) ([\d,]+) /.exec(schedule?.ScheduleExpression ?? '');
    expect(cron).not.toBeNull();
    const [, minute, hours] = cron ?? [];
    const firings = hours.split(',').map((hour) => Number(hour) * 3600 + Number(minute) * 60);
    const lastEnd = (start: number) => start + delivery + age + INIT_ALLOWANCE + timeout;
    // Kyiv midnight, where Inzhur's page changes day.
    for (const start of firings) expect(lastEnd(start)).toBeLessThan(86_400);
    // A retry runs as one even late: a firing before the check hour ends before it.
    const [h, m] = INZHUR_CHECK_FROM.split(':').map(Number);
    const checkFrom = h * 3600 + m * 60;
    for (const start of firings.filter((s) => s < checkFrom))
      expect(lastEnd(start)).toBeLessThan(checkFrom);
    // The checks *The price archive* names, and no other firing.
    expect(firings.filter((s) => s >= checkFrom)).toEqual([10, 13, 16].map((h) => h * 3600));
  });
});

// The one way into the archive from a user stack, owned by the archive so a `dev` deploy can
// re-grant whatever replaces the role; assumed by pattern, never by a `Principal` ARN. [*Cloud target*]
describe('the user stacks reach the archive through a read-only role the archive owns', () => {
  const READER_ROLE = 'ArchiveReaderRole';
  const GRANT = 'ArchiveReaderGrant';
  const GRANT_FUNCTION = 'ArchiveReaderGrantFunction';
  const READER_NAME = 'quirenote-backend-archive-reader';
  const ROOT = 'arn:${AWS::Partition}:iam::${AWS::AccountId}:root';
  /** SAM names a function's role `<stack>-<LogicalId>Role-<suffix>`: the view function's logical id
   *  is `ViewFunction` in either user stack. */
  const TRUST_PATTERN =
    'arn:${AWS::Partition}:iam::${AWS::AccountId}:role/quirenote-backend-user-*-ViewFunctionRole-*';

  /** The pattern as IAM reads it for one account: pseudo parameters resolved, `*` a wildcard. */
  const arnLike = (pattern: string) =>
    new RegExp(
      `^${pattern
        .replaceAll('${AWS::Partition}', 'aws')
        .replaceAll('${AWS::AccountId}', '123456789012')
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replaceAll('*', '.*')}$`,
    );

  it('declares the reader as a fixed-name, bounded role of the archive stack', () => {
    const role = archive.Resources[READER_ROLE];
    expect(role?.Type).toBe('AWS::IAM::Role');
    // The name is the contract a user stack builds the ARN from, under `cfn-exec`'s role prefix.
    expect(Object.keys(role.Properties ?? {}).sort()).toEqual([
      'AssumeRolePolicyDocument',
      'PermissionsBoundary',
      'Policies',
      'RoleName',
    ]);
    expect(intrinsicAt(archiveDoc, 'Resources', READER_ROLE, 'Properties', 'RoleName')).toEqual({
      tag: undefined,
      value: READER_NAME,
    });
    expect(READER_NAME.startsWith('quirenote-backend-')).toBe(true);
  });

  it('may be assumed by the view function roles of either user stack, by pattern and never by ARN', () => {
    const trust = ['Resources', READER_ROLE, 'Properties', 'AssumeRolePolicyDocument'];
    expect(archive.Resources[READER_ROLE].Properties?.AssumeRolePolicyDocument).toEqual({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          // The account: a role ARN here is stored as its id, which SAM's replacement strands.
          Principal: { AWS: ROOT },
          Action: 'sts:AssumeRole',
          Condition: { ArnLike: { 'aws:PrincipalArn': TRUST_PATTERN } },
        },
      ],
    });
    expect(intrinsicAt(archiveDoc, ...trust, 'Statement', 0, 'Principal', 'AWS')).toEqual({
      tag: '!Sub',
      value: ROOT,
    });
    expect(
      intrinsicAt(archiveDoc, ...trust, 'Statement', 0, 'Condition', 'ArnLike', 'aws:PrincipalArn'),
    ).toEqual({ tag: '!Sub', value: TRUST_PATTERN });
    // Two tags in the trust and no other: the two `!Sub` read above.
    const tags: string[] = [];
    visit(archiveDoc.getIn(trust, true) as Node, {
      Node: (_, n) => {
        if (n.tag) tags.push(n.tag);
      },
    });
    expect(tags).toEqual(['!Sub', '!Sub']);
    const admits = arnLike(TRUST_PATTERN);
    for (const env of ['dev', 'prod']) {
      const name = `quirenote-backend-user-${env}-ViewFunctionRole-1ABC2DEF3GH4`;
      expect([env, admits.test(`arn:aws:iam::123456789012:role/${name}`)]).toEqual([env, true]);
      // CloudFormation shortens a generated name past 64 characters (`…-user-pro-Applications…`),
      // and a shortened one would miss the pattern.
      expect([env, name.length <= 64]).toEqual([env, true]);
    }
    for (const other of [
      'arn:aws:iam::123456789012:role/quirenote-backend-user-dev-MigrateFunctionRole-1ABC2DEF3GH4',
      'arn:aws:iam::123456789012:role/quirenote-backend-CaptureFunctionRole-1ABC2DEF3GH4',
      `arn:aws:iam::123456789012:role/${READER_NAME}`,
      'arn:aws:iam::999999999999:role/quirenote-backend-user-dev-ViewFunctionRole-1ABC2DEF3GH4',
    ])
      expect([other, admits.test(other)]).toEqual([other, false]);
  });

  it('grants the reader dsql:DbConnect on the archive cluster and nothing else', () => {
    const statements = [
      'Resources',
      READER_ROLE,
      'Properties',
      'Policies',
      0,
      'PolicyDocument',
      'Statement',
    ];
    expect(grantAt(archiveDoc, statements, 'dsql:DbConnect')).toEqual({
      tag: '!GetAtt',
      value: 'PriceCluster.ResourceArn',
    });
    expect(roleGrants(archive, READER_ROLE)).toEqual({
      statements: [expect.objectContaining({ Action: 'dsql:DbConnect' })],
      managed: [],
    });
    expect(
      intrinsicAt(archiveDoc, 'Resources', READER_ROLE, 'Properties', 'PermissionsBoundary'),
    ).toEqual({ tag: '!Sub', value: BOUNDARY.archive });
  });

  // CloudFormation sends an Update only when a property changes: a renamed role, or a change to
  // the provider's statements, whose hash is a property too.
  it('grants the database mapping from a custom resource keyed on the reader ARN and its code', () => {
    const grant = archive.Resources[GRANT];
    expect(grant?.Type).toBe('Custom::ArchiveReaderGrant');
    // After its log group, which Lambda would otherwise create first, and after the age cap SAM
    // generates from `EventInvokeConfig`, or the first event runs uncapped.
    expect((grant as { DependsOn?: unknown }).DependsOn).toEqual([
      'ArchiveReaderGrantLogGroup',
      `${GRANT_FUNCTION}EventInvokeConfig`,
    ]);
    const props = ['Resources', GRANT, 'Properties'];
    expect(Object.keys(grant.Properties ?? {}).sort()).toEqual([
      'ClusterArn',
      'ReaderRoleArn',
      'Revision',
      'ServiceTimeout',
      'ServiceToken',
    ]);
    expect(intrinsicAt(archiveDoc, ...props, 'ServiceToken')).toEqual({
      tag: '!GetAtt',
      value: `${GRANT_FUNCTION}.Arn`,
    });
    expect(intrinsicAt(archiveDoc, ...props, 'ReaderRoleArn')).toEqual({
      tag: '!GetAtt',
      value: `${READER_ROLE}.Arn`,
    });
    // A replaced cluster holds no `archive_reader` yet, so the cluster is a property too.
    expect(intrinsicAt(archiveDoc, ...props, 'ClusterArn')).toEqual({
      tag: '!GetAtt',
      value: 'PriceCluster.ResourceArn',
    });
    // The provider's code and the connect and SQLSTATE reading it imports, comments and whitespace
    // gone, so a comment-only edit leaves the hash alone.
    const code = ['./archive-reader-grant.ts', './dsql.ts']
      .map((f) => stripTs(readFileSync(new URL(f, import.meta.url), 'utf8'), f))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    const revision = createHash('sha256').update(code).digest('hex').slice(0, 12);
    expect(intrinsicAt(archiveDoc, ...props, 'Revision')).toEqual({
      tag: undefined,
      value: revision,
    });
  });

  // CloudFormation invokes the provider asynchronously, and Lambda can hold an event for hours when
  // throttled: no event may start so late that its run, cold start included, outlives the wait.
  it('starts no run of the provider that could outlive the wait for its answer', () => {
    const service = Number(
      (archive.Resources[GRANT].Properties as { ServiceTimeout?: unknown }).ServiceTimeout,
    );
    const fn = archive.Resources[GRANT_FUNCTION].Properties as {
      Timeout?: number;
      EventInvokeConfig?: Record<string, unknown>;
    };
    const timeout = Number(fn.Timeout ?? archive.Globals?.Function?.Timeout);
    const age = Number(fn.EventInvokeConfig?.MaximumEventAgeInSeconds);
    expect(timeout).toBeGreaterThan(0);
    expect(age).toBeGreaterThanOrEqual(60);
    // Lambda's Init phase runs outside the function's timeout, and takes up to ten seconds.
    const INIT_ALLOWANCE = 20;
    expect(age + INIT_ALLOWANCE + timeout).toBeLessThanOrEqual(service);
    expect(service).toBeLessThanOrEqual(3600);
    // A destination would add a policy no test here counts.
    expect(Object.keys(fn.EventInvokeConfig ?? {}).sort()).toEqual([
      'MaximumEventAgeInSeconds',
      'MaximumRetryAttempts',
    ]);
  });

  // Every table or view admin creates on the archive is readable by the reader on creation: a new
  // one is reviewed as public reference data, then listed here, by module.
  it('lists every table and view the infra modules create, each one reviewed', () => {
    const DDL =
      /CREATE\s+(?:OR\s+REPLACE\s+)?(?:TABLE|VIEW|MATERIALIZED\s+VIEW)\s+(?:IF\s+NOT\s+EXISTS\s+)?((?:\w+\.)?"?\w+"?)/gi;
    // Every CREATE of a table or view, named or not: one whose name the pattern cannot read, built
    // with `${}` or spelt `CREATE TEMP TABLE`, makes the two counts differ.
    const ANY = /\bCREATE\s+(?:[A-Z]+\s+)*?(?:TABLE|VIEW)\b/gi;
    const files = (readdirSync(new URL('.', import.meta.url), { recursive: true }) as string[])
      .map((f) => f.replaceAll('\\', '/'))
      .filter(
        (f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.startsWith('__fixtures__/'),
      );
    const created = Object.fromEntries(
      files
        .map((f) => {
          const code = stripTs(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'), f);
          const names = [...code.matchAll(DDL)].map((m) => m[1]).sort();
          expect([f, (code.match(ANY) ?? []).length]).toEqual([f, names.length]);
          // `SELECT … INTO` makes a table too, and the default makes it readable the same way.
          expect([
            f,
            code.match(
              /\bSELECT\b[^;]*?\bINTO\s+(?:TEMP(?:ORARY)?\s+|UNLOGGED\s+|TABLE\s+)?"?\w+"?\s+FROM\b/gi,
            ) ?? [],
          ]).toEqual([f, []]);
          return [f, names] as const;
        })
        .filter(([, names]) => names.length > 0),
    );
    expect(created).toEqual({
      'capture.ts': ['bond_terms', 'instrument', 'price_capture', 'price_observation'],
      // The runner's ledger, on the USER clusters: the reader never connects there.
      'migrate.ts': ['schema_migration'],
    });
  });

  // Admin's second holder on the archive: `AWS IAM GRANT` is admin's alone to run.
  it('runs the grant as admin on the archive alone, from a function bounded like the rest', () => {
    const fn = archive.Resources[GRANT_FUNCTION];
    expect(fn?.Type).toBe('AWS::Serverless::Function');
    expect(fn.Properties?.Handler).toBe('archive-reader-grant.handler');
    expect(intrinsicAt(archiveDoc, ...envVars(GRANT_FUNCTION), 'DSQL_ENDPOINT')).toEqual({
      tag: '!GetAtt',
      value: 'PriceCluster.Endpoint',
    });
    expect(inlineStatements(archive, GRANT_FUNCTION)).toHaveLength(1);
    expect(
      grantAt(
        archiveDoc,
        ['Resources', GRANT_FUNCTION, 'Properties', 'Policies', 0, 'Statement'],
        'dsql:DbConnectAdmin',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'PriceCluster.ResourceArn' });
    // CloudFormation waits on the answer itself: a DLQ would hold a grant nobody waits for.
    expect(fn.Properties).not.toHaveProperty('DeadLetterQueue');
    expect(
      intrinsicAt(
        archiveDoc,
        'Resources',
        'ArchiveReaderGrantLogGroup',
        'Properties',
        'LogGroupName',
      ),
    ).toEqual({ tag: '!Sub', value: `/aws/lambda/\${${GRANT_FUNCTION}}` });
    expect(archive.Resources.ArchiveReaderGrantLogGroup.Properties).toHaveProperty(
      'RetentionInDays',
    );
  });

  // Read as grants, not text: the view function's `sts:AssumeRole` is the one user-stack grant that
  // assumes a role, and every `dsql:DbConnectAdmin` there is on the user cluster.
  it('reaches the archive as admin from no user-stack function, and lets the view function alone assume a role', () => {
    const admin: string[] = [];
    const assumes: string[] = [];
    for (const [id, r] of resources(user)) {
      const p = (r.Properties ?? {}) as Record<string, unknown>;
      const lists: [(string | number)[], { Action?: unknown }[]][] =
        r.Type === 'AWS::Serverless::Function' || r.Type === 'AWS::Serverless::StateMachine'
          ? ((p.Policies ?? []) as { Statement?: { Action?: unknown }[] }[]).map((x, i) => {
              if (!Array.isArray(x.Statement))
                throw new Error(`${id}: a policy that is not a statement list`);
              return [['Resources', id, 'Properties', 'Policies', i, 'Statement'], x.Statement];
            })
          : r.Type === 'AWS::IAM::Role'
            ? (
                (p.Policies ?? []) as { PolicyDocument: { Statement: { Action?: unknown }[] } }[]
              ).map((x, i) => [
                ['Resources', id, 'Properties', 'Policies', i, 'PolicyDocument', 'Statement'],
                x.PolicyDocument.Statement,
              ])
            : r.Type === 'AWS::IAM::Policy'
              ? [
                  [
                    ['Resources', id, 'Properties', 'PolicyDocument', 'Statement'],
                    (p.PolicyDocument as { Statement: { Action?: unknown }[] }).Statement,
                  ],
                ]
              : [];
      // An action as IAM matches it: a wildcard such as `sts:*` or `*` reaches the target too.
      const reaches = (target: string, actions: unknown[]) =>
        actions.some((a) =>
          new RegExp(
            `^${String(a)
              .replace(/[.+^${}()|[\]\\]/g, '\\$&')
              .replaceAll('*', '.*')}$`,
            'i',
          ).test(target),
        );
      for (const [path, statements] of lists)
        statements.forEach((s, j) => {
          const actions = [s.Action].flat();
          if (reaches('sts:AssumeRole', actions)) assumes.push(id);
          if (reaches('dsql:DbConnectAdmin', actions)) {
            admin.push(id);
            expect([id, intrinsicAt(userDoc, ...path, j, 'Resource')]).toEqual([
              id,
              { tag: '!GetAtt', value: 'UserCluster.ResourceArn' },
            ]);
          }
        });
    }
    expect(admin.sort()).toEqual([
      'ApplicationsFunction',
      'ApproveFunction',
      'ArchiveAdminFunction',
      'ArchiveOperationsFunction',
      'ArchiveRecorderFunction',
      'BackupWakeFunction',
      'DeleteAccountFunction',
      'MigrateFunction',
      'MutationsFunction',
      'PurgeFunction',
      'RateAheadFunction',
      'SweepFunction',
      'ViewFunction',
    ]);
    expect(assumes).toEqual(['ViewFunction']);
    expect(JSON.stringify(user.Resources)).not.toContain('PriceCluster');
  });

  // A parameter, not an import: an imported output pins the stack exporting it, and the user
  // stack deploys first.
  it('takes the archive cluster identifier as a parameter with no default', () => {
    const p = user.Parameters?.ArchiveClusterId as
      { Type: string; MinLength?: number; AllowedPattern?: string; Default?: unknown } | undefined;
    expect(p?.Type).toBe('String');
    expect(p).not.toHaveProperty('Default');
    expect(p?.MinLength).toBe(1);
    expect(p?.AllowedPattern).toBe('^[a-z0-9]+$');
    expect(JSON.stringify(user)).not.toContain('ImportValue');
  });

  // The archive's generated name, read off its `FunctionName` output by the workflow, as the
  // cluster identifier is: the invoke grant names that one function and no other.
  it('takes the capture function’s name as a parameter with no default', () => {
    const p = user.Parameters?.CaptureFunctionName as
      { Type: string; AllowedPattern?: string; Default?: unknown } | undefined;
    expect(p?.Type).toBe('String');
    expect(p).not.toHaveProperty('Default');
    const pattern = new RegExp(p?.AllowedPattern ?? '');
    expect(pattern.test(CAPTURE_NAME)).toBe(true);
    for (const other of [
      'quirenote-backend-user-prod-MigrateFunction-Bay7ThpWrGtq',
      'quirenote-backend-CaptureFunction-*',
      'quirenote-backend-CaptureFunction-',
      'arn:aws:lambda:eu-north-1:1:function:quirenote-backend-CaptureFunction-a',
    ]) {
      expect([other, pattern.test(other)]).toEqual([other, false]);
    }
  });
});

describe('the user stack holds user data and nothing else', () => {
  it('parses as a template', () => {
    expect(userDoc.errors).toEqual([]);
  });

  it('declares exactly one cluster, retained and deletion-protected', () => {
    expect(idsOfType(user, CLUSTER)).toEqual(['UserCluster']);
    const cluster = user.Resources.UserCluster;
    expect(cluster.DeletionPolicy).toBe('Retain');
    expect(cluster.UpdateReplacePolicy).toBe('Retain');
    expect(cluster.Properties?.DeletionProtectionEnabled).toBe(true);
  });

  // An ALLOW-list, not a deny-list of the archive's types: a deny-list is a hole where the
  // next archive resource goes. Identity and monitoring both follow the CLUSTER, the way
  // the runner follows the schema it applies. [*Auth model*]
  //
  // ONE ENTRY FOR THE API, not four, because `Domain:` is SAM's sugar: the transform
  // generates the `DomainName`, `ApiMapping` and `Stage` beside it, and this test reads
  // the template's source rather than its transform output.
  it('uses only the resource types user data and its identity need', () => {
    const allowed = new Set([
      CLUSTER,
      'AWS::Serverless::Function',
      'AWS::Serverless::HttpApi',
      'AWS::Logs::LogGroup',
      'AWS::Cognito::UserPool',
      'AWS::Cognito::UserPoolClient',
      'AWS::Cognito::UserPoolDomain',
      'AWS::Cognito::UserPoolIdentityProvider',
      'AWS::Cognito::ManagedLoginBranding',
      'AWS::Lambda::Permission',
      'AWS::IAM::Policy',
      'AWS::IAM::Role',
      'AWS::Scheduler::Schedule',
      'AWS::Logs::MetricFilter',
      'AWS::CloudWatch::Alarm',
      'AWS::Serverless::StateMachine',
    ]);
    for (const [id, r] of resources(user)) expect([id, allowed.has(r.Type)]).toEqual([id, true]);
  });

  it('carries no queue', () => {
    expect(idsOfType(user, 'AWS::SQS::Queue')).toEqual([]);
  });

  it('holds the runner, the trigger, the application, the approval, the archive read, its operations and their recorder, the relay, the view, the write, the deletion, two watches, the wake, the rate job, the sweep and the purge', () => {
    expect(handlers(user).sort()).toEqual([
      'applications.handler',
      'approve.handler',
      'archive-admin.handler',
      'archive-operations.handler',
      'archive-recorder.handler',
      'auth-relay.handler',
      'backup-freshness.handler',
      'backup-wake.handler',
      'deletion.handler',
      'migrate.handler',
      'mutations.handler',
      'pool-usage.handler',
      'pre-signup.handler',
      'purge.handler',
      'rate-ahead.handler',
      'sweep.handler',
      'view.handler',
    ]);
  });

  it('its runner is pointed at the USER cluster', () => {
    const fn = user.Resources.MigrateFunction;
    expect(fn.Properties?.Handler).toBe('migrate.handler');
    const vars = fn.Properties?.Environment?.Variables ?? {};
    expect(intrinsicAt(userDoc, ...envVars('MigrateFunction'), 'DSQL_ENDPOINT')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.Endpoint',
    });
    expect(JSON.stringify(vars)).not.toContain('PriceCluster');
    expect(vars.FEED_URL).toBeUndefined();
  });

  // THE RUNNER'S REFUSAL MESSAGE AND `docs/DECISIONS.md` BOTH SAY THE CEILING IS ALREADY
  // THE SERVICE MAXIMUM, and `TEARDOWN_RESERVE_MS` is held back out of it. Lowered here,
  // both become false and nothing else would notice — the runner cannot read its own
  // Timeout, so this template is the only place the figure is SET.
  it('gives its runner the largest Timeout Lambda allows', () => {
    expect(user.Resources.MigrateFunction.Properties?.Timeout).toBe(900);
  });

  it('may rewrite the USER cluster and no other', () => {
    expect(
      grantAt(
        userDoc,
        ['Resources', 'MigrateFunction', 'Properties', 'Policies', 0, 'Statement'],
        'dsql:DbConnectAdmin',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'UserCluster.ResourceArn' });
    const policies = user.Resources.MigrateFunction.Properties?.Policies;
    expect(JSON.stringify(policies)).not.toContain('PriceCluster');
    expect(inlineStatements(user, 'MigrateFunction')).toHaveLength(2);
  });

  // THE BACKUP DECISION, AND IT IS ONE SWAPPED `!If` ARM FROM SHIPPING PROD'S PORTFOLIO
  // OUT OF A LOCKED VAULT. The selection matches `app=quirenote` and nothing else, and
  // the vault is Locked — so the tag is not "gets backed up", it is "produces recovery
  // points nobody can delete". Prod's cluster is worth that; dev's is not. Asserted on
  // the PARSED intrinsic, which is the only place the tag survives.
  it('tags prod into the backup selection and dev out of it', () => {
    expect(user.Conditions?.IsProd).toEqual(['Environment', 'prod']);
    expect(user.Resources.UserCluster.Properties?.Tags).toContainEqual({
      Key: 'app',
      Value: ['IsProd', 'quirenote', 'quirenote-dev'],
    });
  });

  // NO DEFAULT, and the tag above is what makes it matter: a deploy that forgot
  // `--parameter-overrides` would resolve silently to whichever value was written here,
  // and one of the two is production.
  it('takes the environment as a parameter with no default', () => {
    const p = user.Parameters?.Environment;
    expect(p?.AllowedValues).toEqual(['dev', 'prod']);
    expect(p).not.toHaveProperty('Default');
  });
});

describe('the user stack watches its own cluster’s backups', () => {
  const WATCH = [
    'BackupFreshnessFunction',
    'BackupFreshnessLogGroup',
    'BackupFreshnessSchedule',
    'BackupFreshnessSchedulerRole',
    'UserBackupAgeMetricFilter',
    'UserBackupAgeAlarm',
    'BackupFreshnessSilenceAlarm',
    'BackupFreshnessErrorAlarm',
  ];

  /** Types this stack holds for monitoring and nothing else, so every one must be prod's.
   *  `AWS::IAM::Role` is deliberately NOT here: the next unrelated one would fail a test
   *  named for this check with a message pointing at the wrong thing. */
  const MONITORING = [
    'AWS::CloudWatch::Alarm',
    'AWS::Logs::MetricFilter',
    'AWS::Scheduler::Schedule',
  ];

  /** A schedule that does work rather than watching it, so it runs in both environments: dev's
   *  cluster holds the official rate and collects cleared data the way prod's does. Its watch is
   *  prod's like every other. */
  const IN_BOTH = ['RateAheadSchedule', 'SweepSchedule', 'PurgeSchedule'];

  it('deploys the whole check on prod only', () => {
    for (const id of WATCH) {
      expect([id, user.Resources[id]?.Type]).not.toEqual([id, undefined]);
      expect([id, user.Resources[id]?.Condition]).toEqual([id, 'IsProd']);
    }
    for (const [id, r] of resources(user))
      if (MONITORING.includes(r.Type) && !IN_BOTH.includes(id))
        expect([id, r.Condition]).toEqual([id, 'IsProd']);
    for (const id of IN_BOTH) expect([id, user.Resources[id]?.Condition]).toEqual([id, undefined]);
  });

  it('reads the USER cluster’s ARN, and never the archive’s', () => {
    const vars = user.Resources.BackupFreshnessFunction.Properties?.Environment?.Variables ?? {};
    expect(intrinsicAt(userDoc, ...envVars('BackupFreshnessFunction'), 'DSQL_CLUSTER_ARN')).toEqual(
      { tag: '!GetAtt', value: 'UserCluster.ResourceArn' },
    );
    expect(JSON.stringify(vars)).not.toContain('PriceCluster');
  });

  it('dimensions the metric and the alarm by the same cluster', () => {
    const cluster = { tag: '!GetAtt', value: 'UserCluster.Identifier' };
    expect(intrinsicAt(userDoc, ...envVars('BackupFreshnessFunction'), 'DSQL_CLUSTER_ID')).toEqual(
      cluster,
    );
    expect(user.Resources.UserBackupAgeAlarm.Properties?.Dimensions).toEqual([
      { Name: 'cluster', Value: 'UserCluster.Identifier' },
    ]);
    expect(
      intrinsicAt(
        userDoc,
        'Resources',
        'UserBackupAgeAlarm',
        'Properties',
        'Dimensions',
        0,
        'Value',
      ),
    ).toEqual(cluster);
    const [transformation] =
      user.Resources.UserBackupAgeMetricFilter.Properties?.MetricTransformations ?? [];
    expect(transformation?.Dimensions).toEqual([{ Key: 'cluster', Value: '$.cluster' }]);
  });

  it('grants a read of the vault and no access to any cluster', () => {
    const policies = JSON.stringify(user.Resources.BackupFreshnessFunction.Properties?.Policies);
    expect(policies).toContain('backup:ListRecoveryPointsByBackupVault');
    expect(policies).not.toContain('dsql:');
    expect(policies).not.toContain('cognito-idp:');
    expect(inlineStatements(user, 'BackupFreshnessFunction')).toHaveLength(1);
    expect(
      grantAt(
        userDoc,
        ['Resources', 'BackupFreshnessFunction', 'Properties', 'Policies', 0, 'Statement'],
        'backup:ListRecoveryPointsByBackupVault',
      ),
    ).toEqual({
      tag: '!Sub',
      value:
        'arn:${AWS::Partition}:backup:${AWS::Region}:${AWS::AccountId}:backup-vault:quirenote-backups',
    });
  });

  it('lets its scheduler invoke that check and nothing else', () => {
    expect(
      grantAt(
        userDoc,
        [
          'Resources',
          'BackupFreshnessSchedulerRole',
          'Properties',
          'Policies',
          0,
          'PolicyDocument',
          'Statement',
        ],
        'lambda:InvokeFunction',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'BackupFreshnessFunction.Arn' });
    expect(roleGrants(user, 'BackupFreshnessSchedulerRole')).toEqual({
      statements: [expect.objectContaining({ Action: 'lambda:InvokeFunction' })],
      managed: [],
    });
  });

  it('alarms at 48 hours, above the value that means no backup exists', () => {
    const alarm = user.Resources.UserBackupAgeAlarm.Properties;
    expect(alarm?.Threshold).toBe(48);
    expect(alarm?.TreatMissingData).toBe('notBreaching');
    expect(NO_BACKUP_HOURS).toBeGreaterThan(alarm?.Threshold ?? 0);
    expect(NO_BACKUP_HOURS).toBeGreaterThan(
      archive.Resources.BackupAgeAlarm.Properties?.Threshold ?? 0,
    );
  });

  it('watches the publisher too, so a dead check is not a quiet one', () => {
    const silence = user.Resources.BackupFreshnessSilenceAlarm.Properties;
    expect(silence?.Namespace).toBe('AWS/Lambda');
    expect(silence?.MetricName).toBe('Invocations');
    expect(silence?.Dimensions).toEqual([
      { Name: 'FunctionName', Value: 'BackupFreshnessFunction' },
    ]);
    expect(silence?.TreatMissingData).toBe('breaching');
    expect(silence?.EvaluationPeriods).toBe(2);
    expect(silence?.Period).toBe(86400);
  });

  it('alarms when the check itself fails, which neither other alarm can see', () => {
    const errors = user.Resources.BackupFreshnessErrorAlarm.Properties;
    expect(errors?.Namespace).toBe('AWS/Lambda');
    expect(errors?.MetricName).toBe('Errors');
    expect(errors?.Dimensions).toEqual([
      { Name: 'FunctionName', Value: 'BackupFreshnessFunction' },
    ]);
    expect(errors?.TreatMissingData).toBe('notBreaching');
  });

  // NO `AlarmActions` AND NO TOPIC, here as everywhere: CloudWatch publishes every state
  // change to EventBridge regardless, and the topic was removed deliberately. [*Alerting*]
  it('carries no alarm action and adds no topic', () => {
    for (const id of [
      'UserBackupAgeAlarm',
      'BackupFreshnessSilenceAlarm',
      'BackupFreshnessErrorAlarm',
    ])
      expect([id, user.Resources[id].Properties?.AlarmActions]).toEqual([id, undefined]);
    expect(idsOfType(user, 'AWS::SNS::Topic')).toEqual([]);
  });

  // THE HOUR IS DERIVED FROM ANOTHER FILE rather than asserted in a sentence.
  // `bootstrap-backups.sh` owns the plan, and its completion window bounds when a night's
  // job can still be running: a check that ran before that bound would measure a job in
  // flight and report yesterday. Nothing coupled the two, so shortening the window in the
  // script would have invalidated this schedule's reasoning silently.
  //
  // MINUTES PAST MIDNIGHT UTC ON BOTH SIDES, comparable only because both are pinned to
  // UTC — which is why BOTH timezones are asserted below rather than assumed: unread,
  // moving the plan to Europe/Kyiv would shift every number on its side while this test
  // went on passing. The plan's window crosses midnight, so the worst case is taken
  // modulo the day; were it ever to stop crossing, this would start demanding "later the
  // same day" and fail a correct configuration.
  it('runs after the backup plan’s worst-case completion', () => {
    const script = readFileSync(join(REPO, 'infra/scripts/bootstrap-backups.sh'), 'utf8');
    expect(script).toContain('"ScheduleExpressionTimezone": "Etc/UTC"');
    const plan = /"ScheduleExpression": "cron\((\d+) (\d+)/.exec(script);
    const start = /"StartWindowMinutes": (\d+)/.exec(script);
    const completion = /"CompletionWindowMinutes": (\d+)/.exec(script);
    expect([plan, start, completion].every((m) => m !== null)).toBe(true);
    const completesAt =
      (Number(plan![2]) * 60 + Number(plan![1]) + Number(start![1]) + Number(completion![1])) %
      1440;

    const schedule = user.Resources.BackupFreshnessSchedule.Properties;
    expect(schedule?.ScheduleExpressionTimezone).toBe('Etc/UTC');
    const check = /^cron\((\d+) (\d+)/.exec(String(schedule?.ScheduleExpression));
    expect(check).not.toBeNull();
    expect(Number(check![2]) * 60 + Number(check![1])).toBeGreaterThan(completesAt);
  });

  // AWS Backup refuses an Idle DSQL cluster, so the stack wakes prod's before each night's plan
  // rather than counting on another job's connection. [*Alerting*]
  const WAKE = [
    'BackupWakeFunction',
    'BackupWakeLogGroup',
    'BackupWakeSchedule',
    'BackupWakeSchedulerRole',
  ];

  it('wakes the cluster on prod only', () => {
    for (const id of WAKE) {
      expect([id, user.Resources[id]?.Type]).not.toEqual([id, undefined]);
      expect([id, user.Resources[id]?.Condition]).toEqual([id, 'IsProd']);
    }
  });

  it('connects to the user cluster as admin and holds no other grant', () => {
    const policies = JSON.stringify(user.Resources.BackupWakeFunction.Properties?.Policies);
    expect(policies).not.toContain('backup:');
    expect(policies).not.toContain('cognito-idp:');
    expect(inlineStatements(user, 'BackupWakeFunction')).toHaveLength(1);
    expect(
      grantAt(
        userDoc,
        ['Resources', 'BackupWakeFunction', 'Properties', 'Policies', 0, 'Statement'],
        'dsql:DbConnectAdmin',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'UserCluster.ResourceArn' });
    expect(intrinsicAt(userDoc, ...envVars('BackupWakeFunction'), 'DSQL_ENDPOINT')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.Endpoint',
    });
  });

  it('lets its scheduler invoke the wake and nothing else', () => {
    expect(
      grantAt(
        userDoc,
        [
          'Resources',
          'BackupWakeSchedulerRole',
          'Properties',
          'Policies',
          0,
          'PolicyDocument',
          'Statement',
        ],
        'lambda:InvokeFunction',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'BackupWakeFunction.Arn' });
    expect(roleGrants(user, 'BackupWakeSchedulerRole')).toEqual({
      statements: [expect.objectContaining({ Action: 'lambda:InvokeFunction' })],
      managed: [],
    });
  });

  // THE PLAN'S START IS READ FROM ITS SCRIPT, as the check above reads its end. The budget is the
  // wake's own retries: Scheduler invokes asynchronously, and Lambda retries a failed invocation
  // twice, a minute and then two minutes after, each attempt up to the function's timeout
  // (lambda/latest/dg/invocation-async-error-handling.html). Both sides UTC, asserted, not assumed.
  it('fires daily, with its retries spent, before the backup plan starts', () => {
    const script = readFileSync(join(REPO, 'infra/scripts/bootstrap-backups.sh'), 'utf8');
    expect(script).toContain('"ScheduleExpressionTimezone": "Etc/UTC"');
    const plan = /"ScheduleExpression": "cron\((\d+) (\d+) \* \* \? \*\)"/.exec(script);
    expect(plan).not.toBeNull();
    const planAt = Number(plan![2]) * 60 + Number(plan![1]);

    const schedule = user.Resources.BackupWakeSchedule.Properties;
    expect(schedule?.ScheduleExpressionTimezone).toBe('Etc/UTC');
    expect(schedule?.FlexibleTimeWindow).toEqual({ Mode: 'OFF' });
    const wake = /^cron\((\d+) (\d+) \* \* \? \*\)$/.exec(String(schedule?.ScheduleExpression));
    expect(wake).not.toBeNull();
    const timeout = Number(user.Resources.BackupWakeFunction.Properties?.Timeout);
    expect(timeout).toBeGreaterThan(0);
    const RETRY_WAITS_MINUTES = 1 + 2;
    const lastAttemptEndsBy =
      Number(wake![2]) * 60 + Number(wake![1]) + RETRY_WAITS_MINUTES + (3 * timeout) / 60;
    expect(lastAttemptEndsBy).toBeLessThan(planAt);
  });

  it('names the idle cluster and the wake in the backup alarm', () => {
    const description = String(user.Resources.UserBackupAgeAlarm.Properties?.AlarmDescription);
    expect(description).toContain('Idle');
    expect(description).toContain('BackupWakeFunction');
  });

  it('leaves the archive’s own check reading the archive alone', () => {
    expect(archive.Resources.BackupAgeAlarm.Properties?.Dimensions).toBeUndefined();
    expect(intrinsicAt(archiveDoc, ...envVars('CaptureFunction'), 'DSQL_CLUSTER_ARN')).toEqual({
      tag: '!GetAtt',
      value: 'PriceCluster.ResourceArn',
    });
    expect(
      archive.Resources.BackupAgeMetricFilter.Properties?.MetricTransformations?.[0]?.Dimensions,
    ).toBeUndefined();
  });
});

describe('the user stack watches its pool against the free tier', () => {
  const POOL_WATCH = [
    'PoolUsageFunction',
    'PoolUsageLogGroup',
    'PoolUsageSchedule',
    'PoolUsageSchedulerRole',
    'PoolUsersMetricFilter',
    'PoolUsersAlarm',
    'PoolUsageSilenceAlarm',
    'PoolUsageErrorAlarm',
  ];

  it('deploys the whole watch on prod only', () => {
    for (const id of POOL_WATCH) {
      expect([id, user.Resources[id]?.Type]).not.toEqual([id, undefined]);
      expect([id, user.Resources[id]?.Condition]).toEqual([id, 'IsProd']);
    }
  });

  it('alarms at 80% of the free tier, and in the direction the argument assumes', () => {
    const alarm = user.Resources.PoolUsersAlarm.Properties;
    expect(alarm?.Threshold).toBe(FREE_TIER_USERS * 0.8);
    expect(alarm?.ComparisonOperator).toBe('GreaterThanThreshold');
    expect(alarm?.Statistic).toBe('Maximum');
    expect(alarm?.TreatMissingData).toBe('notBreaching');
  });

  // What an operator reads when the alarm fires or stays quiet. The comment above the function
  // says the same in the same file, so only the parsed property tells the two apart.
  it('says in its description when the count stops leading the month’s actives', () => {
    const description = user.Resources.PoolUsersAlarm.Properties?.AlarmDescription ?? '';
    expect(description).toMatch(/deleted during the month/);
    expect(description.length).toBeLessThanOrEqual(1024);
  });

  it('reads the metric off the line the handler emits', () => {
    const filter = user.Resources.PoolUsersMetricFilter.Properties;
    expect(filter?.FilterPattern).toBe('{ $.metric = "poolUsers" }');
    const [transformation] = filter?.MetricTransformations ?? [];
    expect(transformation?.MetricNamespace).toBe('Quirenote');
    expect(transformation?.MetricName).toBe('PoolUsers');
    expect(transformation?.MetricValue).toBe('$.value');
    expect(transformation?.Dimensions).toBeUndefined();
    expect(user.Resources.PoolUsersAlarm.Properties?.Dimensions).toBeUndefined();
  });

  it('describes this stack’s pool and reads nothing else', () => {
    const policies = JSON.stringify(user.Resources.PoolUsageFunction.Properties?.Policies);
    expect(policies).toContain('cognito-idp:DescribeUserPool');
    expect(policies).toContain('UserPool.Arn');
    expect(policies).not.toContain('ListUsers');
    expect(policies).not.toContain('AdminGet');
    expect(policies).not.toContain('dsql:');
    expect(policies).not.toContain('backup:');
    expect(inlineStatements(user, 'PoolUsageFunction')).toHaveLength(1);
    expect(
      grantAt(
        userDoc,
        ['Resources', 'PoolUsageFunction', 'Properties', 'Policies', 0, 'Statement'],
        'cognito-idp:DescribeUserPool',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'UserPool.Arn' });
    expect(intrinsicAt(userDoc, ...envVars('PoolUsageFunction'), 'USER_POOL_ID')).toEqual({
      tag: '!Ref',
      value: 'UserPool',
    });
  });

  it('lets its scheduler invoke that count and nothing else', () => {
    expect(
      grantAt(
        userDoc,
        [
          'Resources',
          'PoolUsageSchedulerRole',
          'Properties',
          'Policies',
          0,
          'PolicyDocument',
          'Statement',
        ],
        'lambda:InvokeFunction',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'PoolUsageFunction.Arn' });
    expect(roleGrants(user, 'PoolUsageSchedulerRole')).toEqual({
      statements: [expect.objectContaining({ Action: 'lambda:InvokeFunction' })],
      managed: [],
    });
  });

  it('watches the publisher as well as the number', () => {
    const silence = user.Resources.PoolUsageSilenceAlarm.Properties;
    expect(silence?.Namespace).toBe('AWS/Lambda');
    expect(silence?.MetricName).toBe('Invocations');
    expect(silence?.Dimensions).toEqual([{ Name: 'FunctionName', Value: 'PoolUsageFunction' }]);
    expect(silence?.ComparisonOperator).toBe('LessThanThreshold');
    expect(silence?.TreatMissingData).toBe('breaching');
    expect(silence?.EvaluationPeriods).toBe(2);

    const errors = user.Resources.PoolUsageErrorAlarm.Properties;
    expect(errors?.Namespace).toBe('AWS/Lambda');
    expect(errors?.MetricName).toBe('Errors');
    expect(errors?.Dimensions).toEqual([{ Name: 'FunctionName', Value: 'PoolUsageFunction' }]);
    expect(errors?.ComparisonOperator).toBe('GreaterThanOrEqualToThreshold');
    expect(errors?.TreatMissingData).toBe('notBreaching');
  });

  // NO `AlarmActions` AND NO TOPIC, here as everywhere. [*Alerting*]
  it('carries no alarm action', () => {
    for (const id of ['PoolUsersAlarm', 'PoolUsageSilenceAlarm', 'PoolUsageErrorAlarm'])
      expect([id, user.Resources[id].Properties?.AlarmActions]).toEqual([id, undefined]);
  });

  it('fires once a day, on its own hour', () => {
    const schedule = user.Resources.PoolUsageSchedule.Properties;
    expect(schedule?.ScheduleExpression).toBe('cron(0 5 * * ? *)');
    expect(schedule?.ScheduleExpressionTimezone).toBe('Etc/UTC');
    expect(schedule?.ScheduleExpression).not.toBe(
      user.Resources.BackupFreshnessSchedule.Properties?.ScheduleExpression,
    );
  });
});

describe('the user stack stores the official rate ahead, in both environments', () => {
  const JOB = [
    'RateAheadFunction',
    'RateAheadLogGroup',
    'RateAheadSchedule',
    'RateAheadSchedulerRole',
  ];
  const WATCH = [
    'RateAgeMetricFilter',
    'RateAgeAlarm',
    'RateAheadSilenceAlarm',
    'RateAheadErrorAlarm',
  ];

  it('runs the job in dev and prod, and watches it in prod alone', () => {
    for (const id of JOB) {
      expect([id, user.Resources[id]?.Type]).not.toEqual([id, undefined]);
      expect([id, user.Resources[id]?.Condition]).toEqual([id, undefined]);
    }
    for (const id of WATCH) {
      expect([id, user.Resources[id]?.Type]).not.toEqual([id, undefined]);
      expect([id, user.Resources[id]?.Condition]).toEqual([id, 'IsProd']);
    }
  });

  // NBU sets tomorrow's rate by 15:30 Kyiv, so the first firing is the first whole hour after
  // that, and the later ones ask again, the capture's own pattern. Kyiv's clock, because the
  // deadline is Kyiv's and moves an hour against UTC twice a year.
  it('fires after NBU has set tomorrow’s rate, on Kyiv’s clock', () => {
    const schedule = user.Resources.RateAheadSchedule.Properties;
    expect(schedule?.ScheduleExpression).toBe('cron(0 16,18,20,22 * * ? *)');
    expect(schedule?.ScheduleExpressionTimezone).toBe('Europe/Kyiv');
    const [hours, minutes] = NBU_RATE_SET_BY.split(':').map(Number);
    const firings = /^cron\(0 ([\d,]+) /.exec(schedule?.ScheduleExpression ?? '')?.[1] ?? '';
    for (const hour of firings.split(',').map(Number))
      expect(hour * 60).toBeGreaterThan(hours * 60 + minutes);
  });

  it('gives the job room for both of its fetches', () => {
    const timeout = user.Resources.RateAheadFunction.Properties?.Timeout ?? 0;
    expect(timeout * 1000).toBeGreaterThan(2 * RATE_FETCH_TIMEOUT_MS);
  });

  it('connects to this stack’s cluster and holds no other grant', () => {
    expect(inlineStatements(user, 'RateAheadFunction')).toHaveLength(1);
    expect(
      grantAt(
        userDoc,
        ['Resources', 'RateAheadFunction', 'Properties', 'Policies', 0, 'Statement'],
        'dsql:DbConnectAdmin',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'UserCluster.ResourceArn' });
    expect(intrinsicAt(userDoc, ...envVars('RateAheadFunction'), 'DSQL_ENDPOINT')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.Endpoint',
    });
  });

  it('lets its scheduler invoke that job and nothing else', () => {
    expect(
      grantAt(
        userDoc,
        [
          'Resources',
          'RateAheadSchedulerRole',
          'Properties',
          'Policies',
          0,
          'PolicyDocument',
          'Statement',
        ],
        'lambda:InvokeFunction',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'RateAheadFunction.Arn' });
    expect(roleGrants(user, 'RateAheadSchedulerRole')).toEqual({
      statements: [expect.objectContaining({ Action: 'lambda:InvokeFunction' })],
      managed: [],
    });
  });

  it('reads the age off the line the job emits, with no default', () => {
    const filter = user.Resources.RateAgeMetricFilter.Properties;
    expect(filter?.FilterPattern).toBe('{ $.metric = "rateAgeDays" }');
    const [transformation] = filter?.MetricTransformations ?? [];
    expect(transformation?.MetricNamespace).toBe('Quirenote');
    expect(transformation?.MetricName).toBe('RateAgeDays');
    expect(transformation?.MetricValue).toBe('$.value');
    expect(transformation?.Dimensions).toBeUndefined();
    expect(transformation && 'DefaultValue' in transformation).toBe(false);
  });

  // EVERY DATE ANSWERS, weekends carried forward, so a day whose firings all serve an earlier rate
  // is the anomaly. MINIMUM over the default sliding window, so a failed firing and a later one
  // that stored the rate read as the recovery they are.
  it('alarms when a day ends serving an earlier day’s rate', () => {
    const alarm = user.Resources.RateAgeAlarm.Properties;
    expect(alarm?.Namespace).toBe('Quirenote');
    expect(alarm?.MetricName).toBe('RateAgeDays');
    expect(alarm?.Dimensions).toBeUndefined();
    expect(alarm?.Statistic).toBe('Minimum');
    expect(alarm?.Period).toBe(86400);
    expect(alarm?.EvaluationPeriods).toBe(1);
    expect(alarm?.Threshold).toBe(0);
    expect(alarm?.ComparisonOperator).toBe('GreaterThanThreshold');
    expect(alarm?.TreatMissingData).toBe('notBreaching');
  });

  it('watches the publisher as well as the number', () => {
    const silence = user.Resources.RateAheadSilenceAlarm.Properties;
    expect(silence?.Namespace).toBe('AWS/Lambda');
    expect(silence?.MetricName).toBe('Invocations');
    expect(silence?.Dimensions).toEqual([{ Name: 'FunctionName', Value: 'RateAheadFunction' }]);
    expect(silence?.ComparisonOperator).toBe('LessThanThreshold');
    expect(silence?.TreatMissingData).toBe('breaching');
    expect(silence?.EvaluationPeriods).toBe(2);

    const errors = user.Resources.RateAheadErrorAlarm.Properties;
    expect(errors?.Namespace).toBe('AWS/Lambda');
    expect(errors?.MetricName).toBe('Errors');
    expect(errors?.Dimensions).toEqual([{ Name: 'FunctionName', Value: 'RateAheadFunction' }]);
    expect(errors?.ComparisonOperator).toBe('GreaterThanOrEqualToThreshold');
    expect(errors?.TreatMissingData).toBe('notBreaching');
  });

  // NO `AlarmActions` AND NO TOPIC, here as everywhere. [*Alerting*]
  it('carries no alarm action', () => {
    for (const id of ['RateAgeAlarm', 'RateAheadSilenceAlarm', 'RateAheadErrorAlarm'])
      expect([id, user.Resources[id].Properties?.AlarmActions]).toEqual([id, undefined]);
  });
});

// What `dataset.clear` leaves and an import left idle is collected by a daily job, so the thirty
// days the notice promises hold for a user who never writes again. IN BOTH ENVIRONMENTS, as the
// rate job is: it does work, and its watch is prod's alone. [*User schema and deletes*, *Alerting*]
describe('the user stack sweeps cleared data daily, in both environments', () => {
  const JOB = ['SweepFunction', 'SweepLogGroup', 'SweepSchedule', 'SweepSchedulerRole'];
  const WATCH = [
    'SweepRunMetricFilter',
    'SweepRunFailedMetricFilter',
    'SweepSilenceAlarm',
    'SweepErrorAlarm',
  ];

  it('runs the job in dev and prod, and watches it in prod alone', () => {
    for (const id of JOB) {
      expect([id, user.Resources[id]?.Type]).not.toEqual([id, undefined]);
      expect([id, user.Resources[id]?.Condition]).toEqual([id, undefined]);
    }
    for (const id of WATCH) {
      expect([id, user.Resources[id]?.Type]).not.toEqual([id, undefined]);
      expect([id, user.Resources[id]?.Condition]).toEqual([id, 'IsProd']);
    }
  });

  // DAILY, on the UTC clock the stack's other jobs keep, and with the input that tells a firing
  // from a hand run: with none Scheduler sends `{}`, which a hand invocation sends too.
  it('fires once a day, on Etc/UTC, with the input that marks the firing as scheduled', () => {
    const schedule = user.Resources.SweepSchedule.Properties;
    expect(schedule?.ScheduleExpression).toMatch(/^cron\(\d{1,2} \d{1,2} \* \* \? \*\)$/);
    expect(schedule?.ScheduleExpressionTimezone).toBe('Etc/UTC');
    expect(schedule?.FlexibleTimeWindow).toEqual({ Mode: 'OFF' });
    const target = ['Resources', 'SweepSchedule', 'Properties', 'Target'];
    expect(intrinsicAt(userDoc, ...target, 'Arn')).toEqual({
      tag: '!GetAtt',
      value: 'SweepFunction.Arn',
    });
    expect(intrinsicAt(userDoc, ...target, 'Input')).toEqual({
      tag: undefined,
      value: '{"scheduled":true}',
    });
  });

  it('connects to this stack’s cluster and holds no other grant', () => {
    expect(inlineStatements(user, 'SweepFunction')).toHaveLength(1);
    expect(
      grantAt(
        userDoc,
        ['Resources', 'SweepFunction', 'Properties', 'Policies', 0, 'Statement'],
        'dsql:DbConnectAdmin',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'UserCluster.ResourceArn' });
    expect(intrinsicAt(userDoc, ...envVars('SweepFunction'), 'DSQL_ENDPOINT')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.Endpoint',
    });
  });

  it('lets its scheduler invoke that job and nothing else', () => {
    expect(
      grantAt(
        userDoc,
        [
          'Resources',
          'SweepSchedulerRole',
          'Properties',
          'Policies',
          0,
          'PolicyDocument',
          'Statement',
        ],
        'lambda:InvokeFunction',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'SweepFunction.Arn' });
    expect(roleGrants(user, 'SweepSchedulerRole')).toEqual({
      statements: [expect.objectContaining({ Action: 'lambda:InvokeFunction' })],
      managed: [],
    });
  });

  it('keeps the job’s log group thirty days, under the name its filters read', () => {
    const group = ['Resources', 'SweepLogGroup', 'Properties'];
    expect(intrinsicAt(userDoc, ...group, 'LogGroupName')).toEqual({
      tag: '!Sub',
      value: '/aws/lambda/${SweepFunction}',
    });
    expect(intrinsicAt(userDoc, ...group, 'RetentionInDays')).toEqual({
      tag: undefined,
      value: 30,
    });
  });

  // THE SCHEDULED RUN'S OWN LINES, as the capture's two are read, under names of their own: the
  // capture counts under `Quirenote` too. NO `DefaultValue`: it would publish a 0 for every period
  // with no line, the healthy side of the error alarm.
  it('counts the lines the run writes, under names of its own, with no default', () => {
    const capture = ['ScheduledRunMetricFilter', 'ScheduledRunFailedMetricFilter'].map(
      (id) => archive.Resources[id].Properties?.MetricTransformations?.[0]?.MetricName,
    );
    const filters = [
      ['SweepRunMetricFilter', '{ $.metric = "sweepRun" }', 'SweepRuns'],
      ['SweepRunFailedMetricFilter', '{ $.metric = "sweepRunFailed" }', 'SweepFailures'],
    ] as const;
    for (const [id, pattern, name] of filters) {
      const filter = user.Resources[id].Properties;
      expect([id, filter?.FilterPattern]).toEqual([id, pattern]);
      expect(intrinsicAt(userDoc, 'Resources', id, 'Properties', 'LogGroupName')).toEqual({
        tag: '!Ref',
        value: 'SweepLogGroup',
      });
      expect(filter?.MetricTransformations).toHaveLength(1);
      const [transformation] = filter?.MetricTransformations ?? [];
      expect([id, transformation?.MetricNamespace]).toEqual([id, 'Quirenote']);
      expect([id, transformation?.MetricName]).toEqual([id, name]);
      expect([id, capture.includes(name)]).toEqual([id, false]);
      expect([id, transformation?.MetricValue]).toEqual([id, '$.value']);
      expect(transformation?.Dimensions).toBeUndefined();
      expect(transformation && 'DefaultValue' in transformation).toBe(false);
    }
  });

  // THE LINES, NOT THE FUNCTION'S `Invocations` AND `Errors`: a hand run invokes it too. SILENCE
  // IS `breaching`, because a schedule that never fires writes nothing at all.
  it('alarms on a day with no run line and on a day with a failed one', () => {
    const silence = user.Resources.SweepSilenceAlarm.Properties;
    expect(silence?.Namespace).toBe('Quirenote');
    expect(silence?.MetricName).toBe('SweepRuns');
    expect(silence?.Dimensions).toBeUndefined();
    expect(silence?.Statistic).toBe('Sum');
    expect(silence?.Period).toBe(86400);
    expect(silence?.EvaluationPeriods).toBe(2);
    expect(silence?.Threshold).toBe(1);
    expect(silence?.ComparisonOperator).toBe('LessThanThreshold');
    expect(silence?.TreatMissingData).toBe('breaching');

    const errors = user.Resources.SweepErrorAlarm.Properties;
    expect(errors?.Namespace).toBe('Quirenote');
    expect(errors?.MetricName).toBe('SweepFailures');
    expect(errors?.Dimensions).toBeUndefined();
    expect(errors?.Statistic).toBe('Sum');
    expect(errors?.Period).toBe(86400);
    expect(errors?.EvaluationPeriods).toBe(1);
    expect(errors?.Threshold).toBe(1);
    expect(errors?.ComparisonOperator).toBe('GreaterThanOrEqualToThreshold');
    expect(errors?.TreatMissingData).toBe('notBreaching');
  });

  // NO `AlarmActions` AND NO TOPIC, here as everywhere. [*Alerting*]
  it('carries no alarm action', () => {
    for (const id of ['SweepSilenceAlarm', 'SweepErrorAlarm'])
      expect([id, user.Resources[id].Properties?.AlarmActions]).toEqual([id, undefined]);
  });
});

// A scheduled deletion runs as its last day ends in Kyiv, and one that failed is finished at the
// next run with nobody asking: hourly, on Kyiv's clock, IN BOTH ENVIRONMENTS as the sweep is, and
// watched in prod alone. [*User schema and deletes*, *Alerting*]
describe('the user stack purges the accounts whose deletion is due, hourly, in both environments', () => {
  const JOB = ['PurgeFunction', 'PurgeLogGroup', 'PurgeSchedule', 'PurgeSchedulerRole'];
  const WATCH = [
    'PurgeRunMetricFilter',
    'PurgeRunFailedMetricFilter',
    'PurgeSilenceAlarm',
    'PurgeErrorAlarm',
  ];

  it('runs the job in dev and prod, and watches it in prod alone', () => {
    for (const id of JOB) {
      expect([id, user.Resources[id]?.Type]).not.toEqual([id, undefined]);
      expect([id, user.Resources[id]?.Condition]).toEqual([id, undefined]);
    }
    for (const id of WATCH) {
      expect([id, user.Resources[id]?.Type]).not.toEqual([id, undefined]);
      expect([id, user.Resources[id]?.Condition]).toEqual([id, 'IsProd']);
    }
  });

  // HOURLY ON KYIV'S CLOCK, so the first run after a last day ends is minutes into the next, and a
  // failed one is asked again within the hour. The input tells a firing from a hand run.
  it('fires at five past every hour, on Europe/Kyiv, with the input that marks the firing', () => {
    const schedule = user.Resources.PurgeSchedule.Properties;
    expect(schedule?.ScheduleExpression).toBe('cron(5 * * * ? *)');
    expect(schedule?.ScheduleExpressionTimezone).toBe('Europe/Kyiv');
    expect(schedule?.FlexibleTimeWindow).toEqual({ Mode: 'OFF' });
    const target = ['Resources', 'PurgeSchedule', 'Properties', 'Target'];
    expect(intrinsicAt(userDoc, ...target, 'Arn')).toEqual({
      tag: '!GetAtt',
      value: 'PurgeFunction.Arn',
    });
    expect(intrinsicAt(userDoc, ...target, 'Input')).toEqual({
      tag: undefined,
      value: '{"scheduled":true}',
    });
  });

  // The deletion's own three calls on ONE pool, and the cluster: what the core needs, no more.
  it('connects to this stack’s cluster and deletes in this stack’s pool, and holds no other grant', () => {
    const grants = ['Resources', 'PurgeFunction', 'Properties', 'Policies', 0, 'Statement'];
    expect(inlineStatements(user, 'PurgeFunction')).toHaveLength(2);
    expect(grantAt(userDoc, grants, 'dsql:DbConnectAdmin')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.ResourceArn',
    });
    expect(
      grantAt(userDoc, grants, [
        'cognito-idp:AdminUserGlobalSignOut',
        'cognito-idp:AdminDeleteUser',
        'cognito-idp:ListUsers',
      ]),
    ).toEqual({ tag: '!GetAtt', value: 'UserPool.Arn' });
    expect(intrinsicAt(userDoc, ...envVars('PurgeFunction'), 'DSQL_ENDPOINT')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.Endpoint',
    });
    expect(intrinsicAt(userDoc, ...envVars('PurgeFunction'), 'USER_POOL_ID')).toEqual({
      tag: '!Ref',
      value: 'UserPool',
    });
  });

  it('lets its scheduler invoke that job and nothing else', () => {
    expect(
      grantAt(
        userDoc,
        [
          'Resources',
          'PurgeSchedulerRole',
          'Properties',
          'Policies',
          0,
          'PolicyDocument',
          'Statement',
        ],
        'lambda:InvokeFunction',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'PurgeFunction.Arn' });
    expect(roleGrants(user, 'PurgeSchedulerRole')).toEqual({
      statements: [expect.objectContaining({ Action: 'lambda:InvokeFunction' })],
      managed: [],
    });
  });

  it('keeps the job’s log group thirty days, under the name its filters read', () => {
    const group = ['Resources', 'PurgeLogGroup', 'Properties'];
    expect(intrinsicAt(userDoc, ...group, 'LogGroupName')).toEqual({
      tag: '!Sub',
      value: '/aws/lambda/${PurgeFunction}',
    });
    expect(intrinsicAt(userDoc, ...group, 'RetentionInDays')).toEqual({
      tag: undefined,
      value: 30,
    });
  });

  it('counts the lines the run writes, under names of its own, with no default', () => {
    const filters = [
      ['PurgeRunMetricFilter', '{ $.metric = "purgeRun" }', 'PurgeRuns'],
      ['PurgeRunFailedMetricFilter', '{ $.metric = "purgeRunFailed" }', 'PurgeFailures'],
    ] as const;
    for (const [id, pattern, name] of filters) {
      const filter = user.Resources[id].Properties;
      expect([id, filter?.FilterPattern]).toEqual([id, pattern]);
      expect(intrinsicAt(userDoc, 'Resources', id, 'Properties', 'LogGroupName')).toEqual({
        tag: '!Ref',
        value: 'PurgeLogGroup',
      });
      expect(filter?.MetricTransformations).toHaveLength(1);
      const [transformation] = filter?.MetricTransformations ?? [];
      expect([id, transformation?.MetricNamespace]).toEqual([id, 'Quirenote']);
      expect([id, transformation?.MetricName]).toEqual([id, name]);
      expect([id, transformation?.MetricValue]).toEqual([id, '$.value']);
      expect(transformation?.Dimensions).toBeUndefined();
      expect(transformation && 'DefaultValue' in transformation).toBe(false);
    }
  });

  // THE LINES, NOT THE FUNCTION'S `Invocations` AND `Errors`: a hand run invokes it too. SILENCE
  // IS `breaching`, because a schedule that never fires writes nothing at all.
  it('alarms on a day with no run line and on a day with a failed one', () => {
    const silence = user.Resources.PurgeSilenceAlarm.Properties;
    expect(silence?.Namespace).toBe('Quirenote');
    expect(silence?.MetricName).toBe('PurgeRuns');
    expect(silence?.Dimensions).toBeUndefined();
    expect(silence?.Statistic).toBe('Sum');
    expect(silence?.Period).toBe(86400);
    expect(silence?.EvaluationPeriods).toBe(1);
    expect(silence?.Threshold).toBe(1);
    expect(silence?.ComparisonOperator).toBe('LessThanThreshold');
    expect(silence?.TreatMissingData).toBe('breaching');

    const errors = user.Resources.PurgeErrorAlarm.Properties;
    expect(errors?.Namespace).toBe('Quirenote');
    expect(errors?.MetricName).toBe('PurgeFailures');
    expect(errors?.Dimensions).toBeUndefined();
    expect(errors?.Statistic).toBe('Sum');
    expect(errors?.Period).toBe(86400);
    expect(errors?.EvaluationPeriods).toBe(1);
    expect(errors?.Threshold).toBe(1);
    expect(errors?.ComparisonOperator).toBe('GreaterThanOrEqualToThreshold');
    expect(errors?.TreatMissingData).toBe('notBreaching');
  });

  // NO `AlarmActions` AND NO TOPIC, here as everywhere. [*Alerting*]
  it('carries no alarm action', () => {
    for (const id of ['PurgeSilenceAlarm', 'PurgeErrorAlarm'])
      expect([id, user.Resources[id].Properties?.AlarmActions]).toEqual([id, undefined]);
  });
});

// `POST /mutations` and `GET /state`: the caller's rows in this stack's cluster, and nothing of the
// archive; `GET /me` and `GET /me/account` read the caller's own user and its sign-in factors in
// this stack's pool.
// [*Cloud target*]
describe('the user stack serves the write and the export', () => {
  const grants = ['Resources', 'MutationsFunction', 'Properties', 'Policies', 0, 'Statement'];

  it('connects to this stack’s cluster, reads a user and its factors in this stack’s pool, and holds no other grant', () => {
    expect(inlineStatements(user, 'MutationsFunction')).toHaveLength(2);
    expect(grantAt(userDoc, grants, 'dsql:DbConnectAdmin')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.ResourceArn',
    });
    expect(
      grantAt(userDoc, grants, ['cognito-idp:AdminGetUser', 'cognito-idp:AdminGetUserAuthFactors']),
    ).toEqual({
      tag: '!GetAtt',
      value: 'UserPool.Arn',
    });
  });

  // The gate reads the switch, and without it reads closed.
  it('is told its cluster, its pool and the registration switch, and nothing else', () => {
    const vars = user.Resources.MutationsFunction.Properties?.Environment?.Variables ?? {};
    expect(Object.keys(vars).sort()).toEqual([
      'AWS_REGION_NAME',
      'DSQL_ENDPOINT',
      'NODE_OPTIONS',
      'OPEN_REGISTRATION',
      'USER_POOL_ID',
    ]);
    expect(intrinsicAt(userDoc, ...envVars('MutationsFunction'), 'USER_POOL_ID')).toEqual({
      tag: '!Ref',
      value: 'UserPool',
    });
    expect(intrinsicAt(userDoc, ...envVars('MutationsFunction'), 'DSQL_ENDPOINT')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.Endpoint',
    });
    expect(vars.OPEN_REGISTRATION).toEqual(['IsRegistrationOpen', 'true', 'false']);
  });

  // A claim older than the function can run belongs to an invocation that was killed.
  it('takes a claim over five seconds after the function’s own timeout', () => {
    const timeout = user.Resources.MutationsFunction.Properties?.Timeout ?? 0;
    expect([timeout, timeout + 5]).toEqual([15, CLAIM_WINDOW_SECONDS]);
  });

  it('serves in dev and prod alike', () => {
    for (const id of ['MutationsFunction', 'MutationsLogGroup'])
      expect([id, user.Resources[id]?.Condition]).toEqual([id, undefined]);
  });
});

// `GET /view`: the caller's rows from this stack's cluster, the archive's through the reader role
// the archive owns, and the day's rate. [*Cloud target*]
describe('the user stack serves the derived read', () => {
  const READER_ARN =
    'arn:${AWS::Partition}:iam::${AWS::AccountId}:role/quirenote-backend-archive-reader';
  const grants = ['Resources', 'ViewFunction', 'Properties', 'Policies', 0, 'Statement'];

  // The pool read is the one an open window's gate owes (#577).
  it('connects to this stack’s cluster, reads a user in its pool and assumes the archive reader, and holds no other grant', () => {
    expect(inlineStatements(user, 'ViewFunction')).toHaveLength(3);
    expect(grantAt(userDoc, grants, 'dsql:DbConnectAdmin')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.ResourceArn',
    });
    expect(grantAt(userDoc, grants, 'cognito-idp:AdminGetUser')).toEqual({
      tag: '!GetAtt',
      value: 'UserPool.Arn',
    });
    expect(grantAt(userDoc, grants, 'sts:AssumeRole')).toEqual({ tag: '!Sub', value: READER_ARN });
    // The name the archive gives the role it owns.
    expect(
      intrinsicAt(archiveDoc, 'Resources', 'ArchiveReaderRole', 'Properties', 'RoleName').value,
    ).toBe(READER_ARN.split('/').at(-1));
  });

  // `connectAsArchiveReader()` reads the two archive names; the gate reads the switch, and without
  // it reads closed, so a first visit under open registration would be refused for good, and the
  // pool it asks before it provisions.
  it('is told both clusters, the reader role, the registration switch and its pool, and nothing else', () => {
    const vars = user.Resources.ViewFunction.Properties?.Environment?.Variables ?? {};
    expect(Object.keys(vars).sort()).toEqual([
      'ARCHIVE_ENDPOINT',
      'ARCHIVE_READER_ROLE_ARN',
      'AWS_REGION_NAME',
      'DSQL_ENDPOINT',
      'NODE_OPTIONS',
      'OPEN_REGISTRATION',
      'USER_POOL_ID',
    ]);
    expect(intrinsicAt(userDoc, ...envVars('ViewFunction'), 'DSQL_ENDPOINT')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.Endpoint',
    });
    expect(intrinsicAt(userDoc, ...envVars('ViewFunction'), 'ARCHIVE_ENDPOINT')).toEqual({
      tag: '!Sub',
      value: '${ArchiveClusterId}.dsql.${AWS::Region}.on.aws',
    });
    expect(intrinsicAt(userDoc, ...envVars('ViewFunction'), 'ARCHIVE_READER_ROLE_ARN')).toEqual({
      tag: '!Sub',
      value: READER_ARN,
    });
    expect(vars.OPEN_REGISTRATION).toEqual(['IsRegistrationOpen', 'true', 'false']);
  });

  // A miss fetches NBU's rate on the request path, up to its own timeout.
  it('gives the rate fetch room inside its timeout', () => {
    const timeout = user.Resources.ViewFunction.Properties?.Timeout ?? 0;
    expect(timeout).toBe(15);
    expect(timeout * 1000).toBeGreaterThan(RATE_FETCH_TIMEOUT_MS);
  });

  it('serves in dev and prod, and watches the reader in prod alone', () => {
    for (const id of ['ViewFunction', 'ViewLogGroup'])
      expect([id, user.Resources[id]?.Condition]).toEqual([id, undefined]);
    for (const id of ['ArchiveReaderRefusedMetricFilter', 'ArchiveReaderRefusedAlarm'])
      expect([id, user.Resources[id]?.Condition]).toEqual([id, 'IsProd']);
  });

  it('counts the refusals off the line the reader connection emits, with no default', () => {
    expect(
      intrinsicAt(
        userDoc,
        'Resources',
        'ArchiveReaderRefusedMetricFilter',
        'Properties',
        'LogGroupName',
      ),
    ).toEqual({ tag: '!Ref', value: 'ViewLogGroup' });
    const filter = user.Resources.ArchiveReaderRefusedMetricFilter.Properties;
    expect(filter?.FilterPattern).toBe('{ $.metric = "archiveReaderRefused" }');
    const [transformation] = filter?.MetricTransformations ?? [];
    expect(transformation?.MetricNamespace).toBe('Quirenote');
    expect(transformation?.MetricName).toBe('ArchiveReaderRefusals');
    expect(transformation?.MetricValue).toBe('$.value');
    expect(transformation?.Dimensions).toBeUndefined();
    expect(transformation && 'DefaultValue' in transformation).toBe(false);
  });

  // A re-grant revokes before it grants, so one connection in that instant is refused once; a
  // mapping that stays broken refuses every load.
  it('alarms on a second refusal within the hour, never on the first', () => {
    const alarm = user.Resources.ArchiveReaderRefusedAlarm.Properties;
    expect(alarm?.Namespace).toBe('Quirenote');
    expect(alarm?.MetricName).toBe('ArchiveReaderRefusals');
    expect(alarm?.Dimensions).toBeUndefined();
    expect(alarm?.Statistic).toBe('Sum');
    expect(alarm?.Period).toBe(3600);
    expect(alarm?.EvaluationPeriods).toBe(1);
    expect(alarm?.Threshold).toBe(1);
    expect(alarm?.ComparisonOperator).toBe('GreaterThanThreshold');
    expect(alarm?.TreatMissingData).toBe('notBreaching');
    // NO `AlarmActions` AND NO TOPIC, here as everywhere. [*Alerting*]
    expect(alarm?.AlarmActions).toBeUndefined();
  });
});

// THE RUNNER IS PRODUCTION'S ALONE (*Cloud target*): dev keeps the routes, and its start refuses.
describe('the user stack runs the archive operations in production alone', () => {
  const MACHINE = 'ArchiveOperationsStateMachine';
  const RECORDER = 'ArchiveRecorderFunction';
  const START = 'ArchiveOperationsStartPolicy';
  const PROD_ONLY = [MACHINE, RECORDER, 'ArchiveRecorderLogGroup', START];
  const CAPTURE_ARN =
    'arn:${AWS::Partition}:lambda:${AWS::Region}:${AWS::AccountId}:function:${CaptureFunctionName}';
  const machine = user.Resources[MACHINE];
  const props = (machine?.Properties ?? {}) as Record<string, unknown>;
  type State = Record<string, unknown>;
  const definition = (props.Definition ?? {}) as {
    QueryLanguage?: string;
    TimeoutSeconds?: number;
    StartAt?: string;
    States?: Record<string, State>;
  };
  const states = definition.States ?? {};
  const SERVICE_ERRORS = [
    'Lambda.ClientExecutionTimeoutException',
    'Lambda.ServiceException',
    'Lambda.AWSLambdaException',
    'Lambda.SdkClientException',
    'Lambda.TooManyRequestsException',
  ];
  const RETRY = [
    {
      ErrorEquals: SERVICE_ERRORS,
      IntervalSeconds: 2,
      MaxAttempts: 6,
      BackoffRate: 2,
      JitterStrategy: 'FULL',
    },
  ];

  it('deploys the state machine, the recorder and the start grant in production, and none in dev', () => {
    for (const id of PROD_ONLY) expect([id, user.Resources[id]?.Condition]).toEqual([id, 'IsProd']);
    const ids = (env: Env) => resourcesIn(env).map(({ id }) => id);
    for (const id of PROD_ONLY) {
      expect([id, ids('prod').includes(id)]).toEqual([id, true]);
      expect([id, ids('dev').includes(id)]).toEqual([id, false]);
    }
  });

  it('is a Standard workflow under the stack’s own name and boundary, built from keys this test reads', () => {
    expect(machine?.Type).toBe('AWS::Serverless::StateMachine');
    expect(Object.keys(props).sort()).toEqual(
      [
        'Definition',
        'DefinitionSubstitutions',
        'Name',
        'PermissionsBoundary',
        'Policies',
        'Type',
      ].sort(),
    );
    expect(props.Type).toBe('STANDARD');
    const name = intrinsicAt(userDoc, 'Resources', MACHINE, 'Properties', 'Name');
    expect(name).toEqual({
      tag: '!Sub',
      value: 'quirenote-backend-user-${Environment}-archive-operations',
    });
    // Under production's names, which the boundary's start and the execution role scope it by.
    expect(String(name.value).replace('${Environment}', 'prod')).toMatch(
      /^quirenote-backend-user-p/,
    );
    expect(intrinsicAt(userDoc, 'Resources', MACHINE, 'Properties', 'PermissionsBoundary')).toEqual(
      { tag: '!Sub', value: BOUNDARY.user },
    );
  });

  it('may invoke the capture and the recorder, and nothing else', () => {
    const statements = ['Resources', MACHINE, 'Properties', 'Policies', 0, 'Statement'];
    expect(props.Policies).toHaveLength(1);
    expect((props.Policies as { Statement: unknown[] }[])[0].Statement).toHaveLength(1);
    expect((props.Policies as { Statement: Record<string, unknown>[] }[])[0].Statement[0]).toEqual({
      Sid: 'InvokeTheCaptureAndTheRecorder',
      Effect: 'Allow',
      Action: 'lambda:InvokeFunction',
      Resource: [CAPTURE_ARN, 'ArchiveRecorderFunction.Arn'],
    });
    expect(intrinsicAt(userDoc, ...statements, 0, 'Resource', 0)).toEqual({
      tag: '!Sub',
      value: CAPTURE_ARN,
    });
    expect(intrinsicAt(userDoc, ...statements, 0, 'Resource', 1)).toEqual({
      tag: '!GetAtt',
      value: 'ArchiveRecorderFunction.Arn',
    });
    const subs = ['Resources', MACHINE, 'Properties', 'DefinitionSubstitutions'];
    expect(Object.keys(props.DefinitionSubstitutions ?? {}).sort()).toEqual([
      'CaptureFunctionArn',
      'RecorderFunctionArn',
    ]);
    expect(intrinsicAt(userDoc, ...subs, 'CaptureFunctionArn')).toEqual({
      tag: '!Sub',
      value: CAPTURE_ARN,
    });
    expect(intrinsicAt(userDoc, ...subs, 'RecorderFunctionArn')).toEqual({
      tag: '!GetAtt',
      value: 'ArchiveRecorderFunction.Arn',
    });
  });

  // The read's deadline sits past the run's own; the recorder stamps no finish past it.
  it('times the whole run out before the deadline a read applies', () => {
    expect(definition.QueryLanguage).toBe('JSONata');
    expect(definition.TimeoutSeconds).toBe(RUN_TIMEOUT_SECONDS);
    expect(DEADLINE_SECONDS).toBeGreaterThan(RUN_TIMEOUT_SECONDS);
    expect(definition.StartAt).toBe('Capture');
    expect(Object.keys(states).sort()).toEqual(['Capture', 'Record', 'RecordFailure']);
  });

  it('invokes the capture with the event it was started with, past the capture’s own timeout', () => {
    const capture = states.Capture;
    expect(capture).toEqual({
      Type: 'Task',
      Resource: 'arn:aws:states:::lambda:invoke',
      Arguments: { FunctionName: '${CaptureFunctionArn}', Payload: '{% $states.input.event %}' },
      TimeoutSeconds: 660,
      Retry: RETRY,
      Catch: [
        {
          ErrorEquals: ['States.ALL'],
          Output: {
            operationId: '{% $states.input.operationId %}',
            error: '{% $states.errorOutput %}',
          },
          Next: 'RecordFailure',
        },
      ],
      Output: {
        operationId: '{% $states.input.operationId %}',
        result: '{% $states.result.Payload %}',
      },
      Next: 'Record',
    });
    const captureTimeout = (archive.Globals?.Function as { Timeout?: number } | undefined)?.Timeout;
    expect(capture.TimeoutSeconds).toBeGreaterThan(captureTimeout ?? Infinity);
  });

  // `States.TaskFailed` matches no timeout, so only `States.ALL` takes every capture error to the
  // recorder; and a capture's own error is recorded, never retried. The recorder's are retried:
  // it finishes only a run still going, so a second attempt changes nothing the first wrote.
  it('retries a Lambda service error on every task, and a function error on the recorder’s alone', () => {
    const named = (name: string) =>
      (states[name].Retry as { ErrorEquals: string[] }[])
        .flatMap((r) => r.ErrorEquals)
        .filter((e) => e.startsWith('States.'));
    expect(named('Capture')).toEqual([]);
    for (const name of ['Record', 'RecordFailure'])
      expect([name, named(name)]).toEqual([name, ['States.TaskFailed']]);
  });

  it('hands the recorder what the capture ended with, past the recorder’s own timeout', () => {
    for (const name of ['Record', 'RecordFailure'])
      expect([name, states[name]]).toEqual([
        name,
        {
          Type: 'Task',
          Resource: 'arn:aws:states:::lambda:invoke',
          Arguments: { FunctionName: '${RecorderFunctionArn}', Payload: '{% $states.input %}' },
          TimeoutSeconds: 60,
          Retry: [
            ...RETRY,
            {
              ErrorEquals: ['States.TaskFailed'],
              IntervalSeconds: 2,
              MaxAttempts: 3,
              BackoffRate: 2,
              JitterStrategy: 'FULL',
            },
          ],
          End: true,
        },
      ]);
    const recorderTimeout = (user.Resources[RECORDER]?.Properties as { Timeout?: number }).Timeout;
    expect(recorderTimeout).toBeLessThan(60);
  });

  it('lets the recorder connect to this stack’s cluster and hold no other grant, and serve no route', () => {
    const p = (user.Resources[RECORDER]?.Properties ?? {}) as Record<string, unknown>;
    expect(p.Handler).toBe('archive-recorder.handler');
    expect(p).not.toHaveProperty('Events');
    const policies = p.Policies as { Statement: unknown[] }[];
    expect(policies).toHaveLength(1);
    expect(policies[0].Statement).toHaveLength(1);
    expect(
      grantAt(
        userDoc,
        ['Resources', RECORDER, 'Properties', 'Policies', 0, 'Statement'],
        'dsql:DbConnectAdmin',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'UserCluster.ResourceArn' });
    expect(intrinsicAt(userDoc, ...envVars(RECORDER), 'DSQL_ENDPOINT')).toEqual({
      tag: '!GetAtt',
      value: 'UserCluster.Endpoint',
    });
  });

  it('grants the operations role the start of this state machine and nothing else', () => {
    const p = (user.Resources[START]?.Properties ?? {}) as Record<string, unknown>;
    expect(p.Roles).toHaveLength(1);
    expect(intrinsicAt(userDoc, 'Resources', START, 'Properties', 'Roles', 0)).toEqual({
      tag: '!Ref',
      value: 'ArchiveOperationsFunctionRole',
    });
    const statements = ['Resources', START, 'Properties', 'PolicyDocument', 'Statement'];
    expect((p.PolicyDocument as { Statement: unknown[] }).Statement).toHaveLength(1);
    expect(grantAt(userDoc, statements, 'states:StartExecution')).toEqual({
      tag: '!GetAtt',
      value: `${MACHINE}.Arn`,
    });
  });
});

describe('the capture pipeline exists exactly once across both templates', () => {
  const both = [archive, user];

  it('has one capture handler, and it is the archive stack that has it', () => {
    expect(both.flatMap(handlers).filter((h) => h === 'capture.handler')).toHaveLength(1);
    expect(handlers(archive)).toContain('capture.handler');
  });

  // EACH TARGET AS THE INTRINSIC, and the capture's dead-letter queue with them: `toJS()` reads the
  // literal `CaptureFunction.Arn` as it reads the `!GetAtt`, and the literal is no function's ARN.
  it('schedules the capture once, and the user stack schedules only its own watches, the wake, the rate job, the sweep and the purge', () => {
    const target = (doc: Document, id: string) => [
      id,
      intrinsicAt(doc, 'Resources', id, 'Properties', 'Target', 'Arn'),
    ];
    expect(
      idsOfType(archive, 'AWS::Scheduler::Schedule').map((id) => target(archiveDoc, id)),
    ).toEqual([['CaptureSchedule', { tag: '!GetAtt', value: 'CaptureFunction.Arn' }]]);
    expect(
      intrinsicAt(
        archiveDoc,
        'Resources',
        'CaptureSchedule',
        'Properties',
        'Target',
        'DeadLetterConfig',
        'Arn',
      ),
    ).toEqual({ tag: '!GetAtt', value: 'CaptureDlq.Arn' });
    expect(idsOfType(user, 'AWS::Scheduler::Schedule').map((id) => target(userDoc, id))).toEqual([
      ['BackupFreshnessSchedule', { tag: '!GetAtt', value: 'BackupFreshnessFunction.Arn' }],
      ['BackupWakeSchedule', { tag: '!GetAtt', value: 'BackupWakeFunction.Arn' }],
      ['PoolUsageSchedule', { tag: '!GetAtt', value: 'PoolUsageFunction.Arn' }],
      ['RateAheadSchedule', { tag: '!GetAtt', value: 'RateAheadFunction.Arn' }],
      ['SweepSchedule', { tag: '!GetAtt', value: 'SweepFunction.Arn' }],
      ['PurgeSchedule', { tag: '!GetAtt', value: 'PurgeFunction.Arn' }],
    ]);
  });

  // SCHEDULER DEAD-LETTERS AS THE ROLE A SCHEDULE RUNS AS, so that role grants the send; its policies
  // are held to one so `Policies[0]` is all of them. The queue's keys are an ALLOW-list: a customer
  // key would want a KMS grant as well.
  it('lets each schedule send to the dead-letter queue it names', () => {
    const named = stackDocs.flatMap(([doc, t]) =>
      idsOfType(t, 'AWS::Scheduler::Schedule')
        .filter((id) => doc.hasIn(['Resources', id, 'Properties', 'Target', 'DeadLetterConfig']))
        .map((id) => {
          const target = ['Resources', id, 'Properties', 'Target'];
          const role = idFromArn(doc, ...target, 'RoleArn');
          const policies = t.Resources[role]?.Properties?.Policies as unknown[] | undefined;
          expect([id, policies?.length]).toEqual([id, 1]);
          const queue = idFromArn(doc, ...target, 'DeadLetterConfig', 'Arn');
          const policy = ['Resources', role, 'Properties', 'Policies', 0, 'PolicyDocument'];
          expect([id, grantAt(doc, [...policy, 'Statement'], 'sqs:SendMessage')]).toEqual([
            id,
            { tag: '!GetAtt', value: `${queue}.Arn` },
          ]);
          const dlq = t.Resources[queue];
          expect([queue, dlq?.Type, Object.keys(dlq?.Properties ?? {})]).toEqual([
            queue,
            'AWS::SQS::Queue',
            ['MessageRetentionPeriod'],
          ]);
          return id;
        }),
    );
    expect(named).not.toEqual([]);
  });

  it('declares one archive cluster and one user cluster, and no third', () => {
    expect(both.flatMap((t) => idsOfType(t, CLUSTER))).toEqual(['PriceCluster', 'UserCluster']);
  });
});

// THE SCHEDULED RUN'S OWN SIGNAL, not the function's: `Invocations` and `Errors` count every manual
// mode as well, so a diagnosis read kept a stopped schedule quiet. [*Alerting*]
describe('the capture’s two health alarms read the scheduled run alone', () => {
  const properties = (id: string) => archive.Resources[id].Properties as Record<string, unknown>;

  it('marks the schedule’s event, which no hand invocation carries', () => {
    const input = intrinsicAt(
      archiveDoc,
      'Resources',
      'CaptureSchedule',
      'Properties',
      'Target',
      'Input',
    );
    expect(input.tag).toBeUndefined();
    expect(JSON.parse(String(input.value))).toEqual({ scheduled: true });
  });

  it.each([
    ['ScheduledRunMetricFilter', 'scheduledRun', 'ScheduledRuns'],
    ['ScheduledRunFailedMetricFilter', 'scheduledRunFailed', 'ScheduledRunFailures'],
  ])('%s counts the %s line on the capture’s log group', (id, line, metric) => {
    expect(archive.Resources[id]?.Type).toBe('AWS::Logs::MetricFilter');
    expect(intrinsicAt(archiveDoc, 'Resources', id, 'Properties', 'LogGroupName')).toEqual({
      tag: '!Ref',
      value: 'CaptureLogGroup',
    });
    expect(properties(id).FilterPattern).toBe(`{ $.metric = "${line}" }`);
    expect(properties(id).MetricTransformations).toEqual([
      { MetricNamespace: 'Quirenote', MetricName: metric, MetricValue: '$.value' },
    ]);
  });

  it.each([
    ['SilenceAlarm', 'ScheduledRuns', 'LessThanThreshold', 'breaching'],
    ['ErrorAlarm', 'ScheduledRunFailures', 'GreaterThanOrEqualToThreshold', 'notBreaching'],
  ])('%s reads %s, on the period, threshold and missing data it had', (id, metric, op, missing) => {
    expect(properties(id)).toEqual({
      AlarmDescription: expect.stringContaining('scheduled capture'),
      Namespace: 'Quirenote',
      MetricName: metric,
      Statistic: 'Sum',
      Period: 86400,
      EvaluationPeriods: 1,
      Threshold: 1,
      ComparisonOperator: op,
      TreatMissingData: missing,
    });
  });
});

// A ROLE'S OWN POLICIES ARE READ BESIDE EACH GRANT. These read what else reaches a role in the
// source: a policy resource, the keys SAM builds a function's role from, and who may assume one.
describe('what reaches a role besides its own policies', () => {
  // AN INVENTORY, NOT A SEARCH FOR A ROLE'S NAME, which `!Ref`, `!Sub` and a join each spell. The
  // trigger's stands apart for the cycle its template gives; a connector generates a policy too.
  it('attaches a standalone policy to the trigger, operations and relay roles, and to no other', () => {
    const attaching = [
      'AWS::IAM::Policy',
      'AWS::IAM::ManagedPolicy',
      'AWS::IAM::RolePolicy',
      'AWS::Serverless::Connector',
    ];
    expect(attaching.flatMap((type) => idsOfType(archive, type))).toEqual([]);
    expect(attaching.flatMap((type) => idsOfType(user, type))).toEqual([
      'PreSignUpPolicy',
      'ArchiveOperationsStartPolicy',
      'BotCheckBypassPolicy',
    ]);
    // The embedded form, a resource attribute SAM turns into a connector resource.
    for (const [id, r] of [...resources(archive), ...resources(user)])
      expect([id, 'Connectors' in r]).toEqual([id, false]);
    expect(user.Resources.PreSignUpPolicy.Properties?.Roles).toHaveLength(1);
    expect(intrinsicAt(userDoc, 'Resources', 'PreSignUpPolicy', 'Properties', 'Roles', 0)).toEqual({
      tag: '!Ref',
      value: 'PreSignUpFunctionRole',
    });
  });

  // A FUNCTION'S ROLE IS WHAT SAM BUILDS FROM ITS KEYS, so they are an ALLOW-list, `Globals` read
  // as one more: a swapped role, a trust, a VPC or a destination arrives unlisted.
  it('builds each function role only from keys these tests read', () => {
    // Three of the last five grant: `Policies`, counted per function; `Tracing`, X-Ray's write-only
    // policy; the dead-letter send pinned below. Events are held to HttpApi routes, which grant none,
    // and the boundary, which caps rather than grants, is pinned under "bounds every role".
    const allowed = new Set([
      'CodeUri',
      'Handler',
      'Runtime',
      'Architectures',
      'MemorySize',
      'Timeout',
      'Environment',
      'Policies',
      'Tracing',
      'DeadLetterQueue',
      'Events',
      'PermissionsBoundary',
      // Grants only through a destination, which the capture's and the grant provider's tests refuse.
      'EventInvokeConfig',
    ]);
    const bags = Object.entries({ archive, user }).flatMap(([name, t]) => [
      [`${name} Globals.Function`, t.Globals?.Function ?? {}] as const,
      ...resources(t)
        .filter(([, r]) => r.Type === 'AWS::Serverless::Function')
        .map(([id, r]) => [id, (r.Properties ?? {}) as Record<string, unknown>] as const),
    ]);
    // EVERY FUNCTION BY NAME: one added would bring `Policies` that no test counts.
    expect(bags.map(([id]) => id)).toEqual([
      'archive Globals.Function',
      'CaptureFunction',
      'ArchiveReaderGrantFunction',
      'user Globals.Function',
      'MigrateFunction',
      'PreSignUpFunction',
      'ApplicationsFunction',
      'ApproveFunction',
      'ArchiveAdminFunction',
      'ArchiveOperationsFunction',
      'ArchiveRecorderFunction',
      'AuthRelayFunction',
      'ViewFunction',
      'MutationsFunction',
      'DeleteAccountFunction',
      'BackupFreshnessFunction',
      'BackupWakeFunction',
      'PoolUsageFunction',
      'RateAheadFunction',
      'SweepFunction',
      'PurgeFunction',
    ]);
    for (const [id, bag] of bags) {
      expect([id, Object.keys(bag).filter((k) => !allowed.has(k))]).toEqual([id, []]);
      const events = Object.values((bag.Events ?? {}) as Record<string, { Type?: unknown }>);
      expect([id, events.filter((e) => e.Type !== 'HttpApi')]).toEqual([id, []]);
    }
    expect(bags.filter(([, bag]) => 'DeadLetterQueue' in bag).map(([id]) => id)).toEqual([
      'CaptureFunction',
    ]);
    expect(bags.filter(([, bag]) => 'EventInvokeConfig' in bag).map(([id]) => id)).toEqual([
      'CaptureFunction',
      'ArchiveReaderGrantFunction',
    ]);
    const dlq = ['Resources', 'CaptureFunction', 'Properties', 'DeadLetterQueue'];
    expect(intrinsicAt(archiveDoc, ...dlq, 'Type')).toEqual({ tag: undefined, value: 'SQS' });
    expect(intrinsicAt(archiveDoc, ...dlq, 'TargetArn')).toEqual({
      tag: '!GetAtt',
      value: 'CaptureDlq.Arn',
    });
  });

  // WHO MAY ASSUME A ROLE, found from the schedules so an added one brings its role in; the trust
  // is read for tags too, the account's `!Ref` its one, and the role's keys are its policies and
  // the boundary.
  it('lets the scheduler alone assume each role a schedule runs as', () => {
    const trust = {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { Service: 'scheduler.amazonaws.com' },
          Action: 'sts:AssumeRole',
          Condition: { StringEquals: { 'aws:SourceAccount': 'AWS::AccountId' } },
        },
      ],
    };
    const account = ['Statement', 0, 'Condition', 'StringEquals', 'aws:SourceAccount'];
    const roles = stackDocs.flatMap(([doc, t]) =>
      idsOfType(t, 'AWS::Scheduler::Schedule').map((schedule) => {
        const role = idFromArn(doc, 'Resources', schedule, 'Properties', 'Target', 'RoleArn');
        const properties = t.Resources[role]?.Properties ?? {};
        expect([role, Object.keys(properties).sort()]).toEqual([
          role,
          ['AssumeRolePolicyDocument', 'PermissionsBoundary', 'Policies'],
        ]);
        expect([role, properties.AssumeRolePolicyDocument]).toEqual([role, trust]);
        const trustAt = ['Resources', role, 'Properties', 'AssumeRolePolicyDocument'];
        const tags: string[] = [];
        visit(doc.getIn(trustAt, true) as Node, {
          Node: (_, n) => {
            if (n.tag) tags.push(n.tag);
          },
        });
        expect([role, tags]).toEqual([role, ['!Ref']]);
        expect([role, intrinsicAt(doc, ...trustAt, ...account)]).toEqual([
          role,
          { tag: '!Ref', value: 'AWS::AccountId' },
        ]);
        return role;
      }),
    );
    // Every declared role but the archive reader, whose trust is read under its own describe.
    const declared = stackDocs
      .flatMap(([, t]) => idsOfType(t, 'AWS::IAM::Role'))
      .filter((id) => id !== 'ArchiveReaderRole');
    expect(declared).not.toEqual([]);
    // A role two schedules share is one role.
    expect([...new Set(roles)].sort()).toEqual(declared.sort());
  });

  // `cfn-exec` creates or changes a role only when it carries this boundary, so a role without it
  // fails the deploy. SAM's generated role takes it from the function or `Globals`, a declared role
  // from its own properties.
  it('bounds every role either stack creates', () => {
    for (const [name, doc, t] of deployed('dev')) {
      const bounded = [
        ...idsOfType(t, 'AWS::Serverless::Function').map((id) => {
          const own = (t.Resources[id].Properties ?? {}) as Record<string, unknown>;
          const at =
            'PermissionsBoundary' in own
              ? ['Resources', id, 'Properties', 'PermissionsBoundary']
              : ['Globals', 'Function', 'PermissionsBoundary'];
          return [id, intrinsicAt(doc, ...at)] as const;
        }),
        ...[
          ...idsOfType(t, 'AWS::IAM::Role'),
          ...idsOfType(t, 'AWS::Serverless::StateMachine'),
        ].map(
          (id) =>
            [id, intrinsicAt(doc, 'Resources', id, 'Properties', 'PermissionsBoundary')] as const,
        ),
      ];
      expect(bounded.length).toBeGreaterThan(0);
      for (const [id, boundary] of bounded)
        expect([id, boundary]).toEqual([id, { tag: '!Sub', value: BOUNDARY[name] }]);
    }
  });
});

// THE TAG IS WHAT THE EXECUTION ROLES AND THE BOUNDARIES SCOPE A CLUSTER OR A POOL BY: their ids
// are generated, so a name pattern cannot tell production's from dev's, and `app` cannot be the
// key because production and the archive share it for the backup selection.
describe('every cluster and pool carries its environment tag', () => {
  it('tags the archive cluster as the archive', () => {
    expect(archive.Resources.PriceCluster.Properties?.Tags).toContainEqual({
      Key: 'env',
      Value: 'archive',
    });
  });

  it("tags the user cluster with the stack's environment, beside the backup tag", () => {
    const tags = user.Resources.UserCluster.Properties?.Tags ?? [];
    const at = tags.findIndex((t) => t.Key === 'env');
    expect(at).toBeGreaterThan(-1);
    expect(
      intrinsicAt(userDoc, 'Resources', 'UserCluster', 'Properties', 'Tags', at, 'Value'),
    ).toEqual({ tag: '!Ref', value: 'Environment' });
    expect(tags.map((t) => t.Key).sort()).toEqual(['app', 'env']);
  });

  it("tags the pool with the stack's environment", () => {
    expect(
      intrinsicAt(userDoc, 'Resources', 'UserPool', 'Properties', 'UserPoolTags', 'env'),
    ).toEqual({ tag: '!Ref', value: 'Environment' });
  });

  it('gives every cluster and pool exactly one env tag', () => {
    for (const { name, id, r } of [...resourcesIn('dev'), ...resourcesIn('prod')]) {
      if (r.Type !== CLUSTER && r.Type !== 'AWS::Cognito::UserPool') continue;
      const p = (r.Properties ?? {}) as { Tags?: { Key: string }[]; UserPoolTags?: object };
      const keys =
        r.Type === CLUSTER
          ? (p.Tags ?? []).map((t) => t.Key).filter((k) => k === 'env')
          : Object.keys(p.UserPoolTags ?? {}).filter((k) => k === 'env');
      expect([name, id, keys]).toEqual([name, id, ['env']]);
    }
  });
});

// EXACTLY THE ACTIONS THE ROLES ARE GRANTED, no more and no less, over resources that cover every one
// a template names outright. A grant the boundary lacks deploys green and is refused only when the
// function first makes the call; an action it allows that no role is granted is room a crafted
// template could use.
describe('the boundary allows exactly the actions the stack roles are granted', () => {
  type Statement = {
    Effect?: string;
    Action?: string | string[];
    NotAction?: unknown;
    Resource?: unknown;
  };
  // SAM attaches both to every role it generates here, the second for `Tracing: Active`. Read with
  // `aws iam get-policy-version --policy-arn arn:aws:iam::aws:policy/<path+name> --version-id <default>`.
  const BASIC_EXECUTION = ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'];
  const XRAY_WRITE_ONLY = [
    'xray:PutTraceSegments',
    'xray:PutTelemetryRecords',
    'xray:GetSamplingRules',
    'xray:GetSamplingTargets',
    'xray:GetSamplingStatisticSummaries',
  ];

  /** THROWS on what it cannot count, rather than stepping over it: a `NotAction`, a Deny, a policy
   *  template or a managed policy would each grant outside the set this compares. */
  const actionsOf = (where: string, statements: Statement[]) =>
    statements.flatMap((s) => {
      if (s.Effect !== 'Allow' || s.NotAction !== undefined || s.Action === undefined)
        throw new Error(`${where}: a statement other than an Allow of named actions`);
      return [s.Action].flat();
    });

  /** The actions the roles of ONE ENVIRONMENT are granted: the archive is dev's, and a resource
   *  hanging off `IsProd` is production's alone. */
  const granted = (env: Env) =>
    resourcesIn(env).flatMap(({ name, t, id, r }) => {
      const where = `${name} ${id}`;
      const p = (r.Properties ?? {}) as Record<string, unknown>;
      if (r.Type === 'AWS::Serverless::Function') {
        const statements = ((p.Policies ?? []) as unknown[]).flatMap((policy) => {
          if (typeof policy !== 'object' || policy === null || !('Statement' in policy))
            throw new Error(`${where}: a policy that is not an inline statement list`);
          return policy.Statement as Statement[];
        });
        const tracing = p.Tracing ?? t.Globals?.Function?.Tracing;
        return [
          ...actionsOf(where, statements),
          ...BASIC_EXECUTION,
          ...(tracing === 'Active' ? XRAY_WRITE_ONLY : []),
          ...((p.DeadLetterQueue as { Type?: string } | undefined)?.Type === 'SQS'
            ? ['sqs:SendMessage']
            : []),
        ];
      }
      // SAM builds its role from `Policies` alone, and attaches a managed policy only for tracing;
      // logging would need log-delivery grants this test would then have to count.
      if (r.Type === 'AWS::Serverless::StateMachine') {
        if (p.Tracing !== undefined || p.Logging !== undefined)
          throw new Error(`${where}: a state machine SAM would attach a managed policy to`);
        return actionsOf(
          where,
          ((p.Policies ?? []) as { Statement: Statement[] }[]).flatMap((x) => x.Statement),
        );
      }
      if (r.Type === 'AWS::IAM::Role') {
        if (p.ManagedPolicyArns !== undefined) throw new Error(`${where}: a managed policy`);
        const policies = (p.Policies ?? []) as { PolicyDocument: { Statement: Statement[] } }[];
        return actionsOf(
          where,
          policies.flatMap((x) => x.PolicyDocument.Statement),
        );
      }
      if (r.Type === 'AWS::IAM::Policy')
        return actionsOf(where, (p.PolicyDocument as { Statement: Statement[] }).Statement);
      return [];
    });

  // IAM matches an action name case-blind.
  const set = (actions: string[]) => [...new Set(actions.map((a) => a.toLowerCase()))].sort();

  const boundary = (env: Env) => {
    const policy = JSON.parse(readFileSync(boundaryFile(env), 'utf8')) as {
      Version?: string;
      Statement: Statement[];
    };
    expect(policy.Version).toBe('2012-10-17');
    return {
      allows: policy.Statement.filter((s) => s.Effect !== 'Deny'),
      denies: policy.Statement.filter((s) => s.Effect === 'Deny'),
    };
  };

  it.each(ENVS)('%s: names the actions the templates grant, and no other', (env) => {
    expect(set(actionsOf('the boundary', boundary(env).allows))).toEqual(set(granted(env)));
  });

  // DEV'S NAMES ARE THE ACCOUNT'S MINUS PRODUCTION'S: the archive's generated names carry no prefix
  // of their own, so dev's wildcard is `quirenote-backend-*` and one Deny takes production's names
  // back out. Production's wildcard names only its own, so it carries no Deny.
  it.each(ENVS)('%s: denies only production’s names, and only on dev’s side', (env) => {
    const denies = boundary(env).denies;
    if (env === 'prod') {
      expect(denies).toEqual([]);
      return;
    }
    expect(denies.map((s) => (s as { Sid?: string }).Sid)).toEqual(['NotProductionsNames']);
    const named = denies.flatMap((s) => [s.Resource].flat().map(String));
    expect(named.length).toBeGreaterThan(0);
    for (const r of named) expect(r).toMatch(/quirenote-backend-user-p\*/);
  });

  /** The statements a template writes itself, each resource as its DOCUMENT node: `toJS()` drops
   *  the tag, and a `!Ref` or a `!Sub` of a parameter would read as a plain name. */
  const written = (env: Env) =>
    resourcesIn(env).flatMap(({ doc, id, r }) => {
      const p = (r.Properties ?? {}) as Record<string, unknown>;
      const at = ['Resources', id, 'Properties'];
      const lists: [(string | number)[], Statement[]][] =
        r.Type === 'AWS::Serverless::Function' || r.Type === 'AWS::Serverless::StateMachine'
          ? ((p.Policies ?? []) as { Statement: Statement[] }[]).map((x, i) => [
              [...at, 'Policies', i, 'Statement'],
              x.Statement,
            ])
          : r.Type === 'AWS::IAM::Role'
            ? ((p.Policies ?? []) as { PolicyDocument: { Statement: Statement[] } }[]).map(
                (x, i) => [
                  [...at, 'Policies', i, 'PolicyDocument', 'Statement'],
                  x.PolicyDocument.Statement,
                ],
              )
            : r.Type === 'AWS::IAM::Policy'
              ? [
                  [
                    [...at, 'PolicyDocument', 'Statement'],
                    (p.PolicyDocument as { Statement: Statement[] }).Statement,
                  ],
                ]
              : [];
      return lists.flatMap(([path, statements]) =>
        statements.map((s, j) => ({
          where: id,
          actions: actionsOf(id, [s]),
          resources: Array.isArray(s.Resource)
            ? s.Resource.map((_, k) => doc.getIn([...path, j, 'Resource', k], true))
            : [doc.getIn([...path, j, 'Resource'], true)],
        })),
      );
    });

  // A NAME WRITTEN OUT, the vault's say, is the boundary's to cover as well: renamed in a template
  // alone, it deploys green and is refused at the first call. A resource read off another one
  // (`!GetAtt`) is named at deploy time, so it is the boundary's wildcard that has to hold it.
  it.each(ENVS)('%s: covers each resource a template names outright', (env) => {
    const allows = boundary(env).allows;
    const glob = (pattern: string) =>
      new RegExp(
        `^${pattern
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replaceAll('*', '.*')
          .replaceAll('?', '.')}$`,
      );
    // THROWS on a resource it cannot read, like `actionsOf`: a long-form `Fn::Sub`, a `!Join`, a
    // `!Ref` or a `!Sub` of a parameter would otherwise leave the test green over a name it never
    // compared. Only a scalar `!GetAtt` is skipped, being named at deploy time.
    const outright = (where: string, node: unknown) => {
      if (!isScalar(node)) throw new Error(`${where}: a resource that is not a single value`);
      if (node.tag === '!GetAtt') return undefined;
      const r = node.value;
      if (
        typeof r !== 'string' ||
        (node.tag !== undefined && node.tag !== '!Sub') ||
        (r !== '*' && !r.startsWith('arn:'))
      )
        throw new Error(
          `${where}: a resource this test cannot read: ${node.tag ?? ''} ${String(r)}`,
        );
      // `Environment` is resolved to the environment under test: each stack is deployed with it set
      // so, and the name compared is the one that environment's role reads. The capture's name is
      // the archive's own, the same in both.
      const named = r
        .replaceAll('${AWS::Partition}', 'aws')
        .replaceAll('${AWS::Region}', 'eu-north-1')
        .replaceAll('${AWS::AccountId}', '123456789012')
        .replaceAll('${Environment}', env)
        .replaceAll('${CaptureFunctionName}', CAPTURE_NAME);
      if (named.includes('${'))
        throw new Error(`${where}: a resource naming more than the account and environment`);
      return named;
    };
    const checked = written(env).flatMap(({ where, actions, resources: named }) =>
      named
        .map((r) => outright(where, r))
        .filter((r): r is string => r !== undefined)
        .flatMap((r) =>
          actions.map((action) => {
            const patterns = allows
              .filter((s) =>
                [s.Action].flat().some((a) => String(a).toLowerCase() === action.toLowerCase()),
              )
              .flatMap((s) => [s.Resource].flat().map(String));
            return [where, action, r, patterns.some((p) => glob(p).test(r))];
          }),
        ),
    );
    expect(checked.length).toBeGreaterThan(0);
    for (const [where, action, r, covered] of checked)
      expect(covered, `${where}: ${action} on ${r}`).toBe(true);
  });

  it('is the policy the templates name, per environment', () => {
    expect(BOUNDARY.archive.endsWith(`:policy/${basename(boundaryFile('dev'), '.json')}`)).toBe(
      true,
    );
    for (const env of ENVS)
      expect(
        BOUNDARY.user
          .replace('${Environment}', env)
          .endsWith(`:policy/${basename(boundaryFile(env), '.json')}`),
      ).toBe(true);
  });

  // The repository is public: the account id belongs in the policy IAM holds, never in a file here.
  it.each(ENVS)('%s: carries no account id', (env) => {
    expect(readFileSync(boundaryFile(env), 'utf8')).not.toMatch(/\d{12}/);
    expect(readFileSync(execRoleFile(env), 'utf8')).not.toMatch(/\d{12}/);
  });
});

// The execution roles are hand-made and no deploy reads their files, so a grant can outlive what
// used it. ONE PER ENVIRONMENT, each reaching its own environment's resources by tag and by name.
describe('each execution role grants only services the resource types it deploys use', () => {
  type Statement = {
    Sid?: string;
    Effect?: string;
    Principal?: unknown;
    Action?: string | string[];
    NotAction?: unknown;
    Resource?: unknown;
    Condition?: Record<string, Record<string, unknown>>;
  };

  /** Per resource type, the IAM services its CloudFormation schema names in its handlers and its
   *  `tagging.permissions`: all that deploying it may call. Transcribed from
   *  https://schema.cloudformation.eu-north-1.amazonaws.com/CloudformationSchema.zip */
  const HANDLER_SERVICES: Record<string, string[]> = {
    'AWS::ApiGatewayV2::Api': ['apigateway', 's3'],
    'AWS::ApiGatewayV2::ApiMapping': ['apigateway'],
    'AWS::ApiGatewayV2::DomainName': ['apigateway', 's3'],
    'AWS::ApiGatewayV2::Stage': ['apigateway'],
    'AWS::CloudWatch::Alarm': ['cloudwatch'],
    'AWS::Cognito::ManagedLoginBranding': ['cognito-idp'],
    'AWS::Cognito::UserPool': ['cognito-idp', 'iam', 'kms'],
    'AWS::Cognito::UserPoolClient': ['cognito-idp', 'iam'],
    'AWS::Cognito::UserPoolDomain': ['cloudfront', 'cognito-idp', 'kms'],
    'AWS::Cognito::UserPoolIdentityProvider': ['cognito-idp'],
    'AWS::DSQL::Cluster': ['dsql', 'iam', 'kms'],
    'AWS::IAM::Policy': ['iam'],
    'AWS::IAM::Role': ['iam'],
    'AWS::Lambda::EventInvokeConfig': ['lambda'],
    'AWS::Lambda::Function': ['ec2', 'elasticfilesystem', 'iam', 'kms', 'lambda', 's3', 's3files'],
    'AWS::Lambda::Permission': ['lambda'],
    'AWS::Logs::LogGroup': ['firehose', 'logs', 's3'],
    'AWS::Logs::MetricFilter': ['logs'],
    'AWS::SQS::Queue': ['sqs'],
    'AWS::Scheduler::Schedule': ['iam', 'scheduler'],
    'AWS::StepFunctions::StateMachine': ['iam', 'kms', 's3', 'states'],
  };

  // What the SAM transform turns its two types into here, read off `samtranslator`'s output.
  const SAM_EXPANDS: Record<string, string[]> = {
    'AWS::Serverless::Function': [
      'AWS::Lambda::Function',
      'AWS::IAM::Role',
      'AWS::Lambda::Permission',
      'AWS::Lambda::EventInvokeConfig',
    ],
    'AWS::Serverless::HttpApi': [
      'AWS::ApiGatewayV2::Api',
      'AWS::ApiGatewayV2::Stage',
      'AWS::ApiGatewayV2::DomainName',
      'AWS::ApiGatewayV2::ApiMapping',
    ],
    'AWS::Serverless::StateMachine': ['AWS::StepFunctions::StateMachine', 'AWS::IAM::Role'],
  };

  // THE THREE STATEMENTS NO DECLARED TYPE ACCOUNTS FOR, each held to its one action and to a
  // template the environment deploys that still needs it. Their resources and conditions are the
  // file's, not read here.
  const NEEDS: Record<string, { action: string; needed: (env: Env) => boolean }> = {
    // CloudFormation invokes the custom resource's function as this role.
    InvokeTheGrantProvider: {
      action: 'lambda:InvokeFunction',
      needed: (env) =>
        resourcesIn(env).some(
          ({ doc, id, r }) =>
            r.Type.startsWith('Custom::') &&
            intrinsicAt(doc, 'Resources', id, 'Properties', 'ServiceToken').value ===
              'ArchiveReaderGrantFunction.Arn',
        ),
    },
    // The SAM transform runs as this role.
    ApplyTheSamTransform: {
      action: 'cloudformation:CreateChangeSet',
      needed: (env) =>
        deployed(env).some(([, , t]) =>
          [t.Transform].flat().includes('AWS::Serverless-2016-10-31'),
        ),
    },
    // A regional custom domain makes API Gateway create its service-linked role.
    ApiGatewayServiceLinkedRole: {
      action: 'iam:CreateServiceLinkedRole',
      // SAM makes every HttpApi domain regional.
      needed: (env) =>
        deployed(env).some(
          ([, , t]) =>
            (t.Globals as { HttpApi?: { Domain?: unknown } } | undefined)?.HttpApi?.Domain !==
              undefined ||
            resources(t).some(
              ([, r]) =>
                r.Type === 'AWS::ApiGatewayV2::DomainName' ||
                (r.Type === 'AWS::Serverless::HttpApi' &&
                  (r.Properties as Record<string, unknown> | undefined)?.Domain !== undefined),
            ),
        ),
    },
  };

  const declared = (env: Env) =>
    resourcesIn(env).flatMap(({ r }) =>
      r.Type.startsWith('Custom::') ? [] : (SAM_EXPANDS[r.Type] ?? [r.Type]),
    );

  const used = (env: Env) =>
    new Set(
      declared(env).flatMap((type) => {
        const services = HANDLER_SERVICES[type];
        if (services === undefined) throw new Error(`${type}: no handler services transcribed`);
        return services;
      }),
    );

  const policy = (env: Env) => {
    const p = JSON.parse(readFileSync(execRoleFile(env), 'utf8')) as {
      Version?: string;
      Statement?: unknown;
    };
    if (p.Version !== '2012-10-17' || !Array.isArray(p.Statement))
      throw new Error(`${env}: a file that is not a policy`);
    return p.Statement as Statement[];
  };

  const allowed = (env: Env) =>
    policy(env)
      .filter((s) => s.Effect !== 'Deny')
      .flatMap((s) => {
        if (s.Effect !== 'Allow' || s.NotAction !== undefined || s.Action === undefined)
          throw new Error(`${s.Sid}: a statement other than an Allow or a Deny of named actions`);
        return [s.Action].flat().map((action) => ({ sid: s.Sid, action }));
      });

  it.each(ENVS)(
    '%s: is actually looking: the policy parses and holds the statements it is known by',
    (env) => {
      const sids = policy(env).map((s) => s.Sid);
      expect(sids).toEqual(
        expect.arrayContaining([
          'Database',
          'Function',
          'NoResourceLevelSupport',
          'ApplyTheSamTransform',
          'ApiGatewayServiceLinkedRole',
        ]),
      );
      expect(declared(env)).toEqual(
        expect.arrayContaining(['AWS::DSQL::Cluster', 'AWS::Lambda::Function']),
      );
    },
  );

  it.each(ENVS)(
    '%s: grants no service that neither a deployed type nor a named need uses',
    (env) => {
      const services = used(env);
      const offenders = allowed(env).flatMap(({ sid, action }) => {
        const need = sid === undefined ? undefined : NEEDS[sid];
        if (need === undefined)
          return services.has(action.split(':')[0]) ? [] : [`${sid}: ${action}`];
        if (action !== need.action) return [`${sid}: ${action} is not its need`];
        return need.needed(env) ? [] : [`${sid}: nothing deployed needs it`];
      });
      expect([...new Set(offenders)]).toEqual([]);
    },
  );

  // The custom resource and both capped functions live in the archive, which production never deploys.
  it('grants the custom resource’s invoke and the async invocation’s configuration to dev alone', () => {
    const invokes = (env: Env) =>
      policy(env)
        .map((s) => s.Sid)
        .filter((sid) => sid === 'InvokeTheGrantProvider' || sid === 'ConfigureAsyncInvocation');
    expect(invokes('dev').sort()).toEqual(['ConfigureAsyncInvocation', 'InvokeTheGrantProvider']);
    expect(invokes('prod')).toEqual([]);
  });

  // The deploy creates each function's `EventInvokeConfig` as dev's role, by one function's name
  // prefix: a function capped without its prefix here fails the archive deploy.
  it('lets dev configure the async invocation of each archive function that caps it, and no other', () => {
    const capped = resources(archive)
      .filter(([, r]) => r.Type === 'AWS::Serverless::Function')
      .filter(([, r]) => 'EventInvokeConfig' in (r.Properties ?? {}))
      .map(([id]) => `arn:aws:lambda:eu-north-1:*:function:quirenote-backend-${id}-*`);
    const configure = policy('dev').find((s) => s.Sid === 'ConfigureAsyncInvocation');
    expect([configure?.Resource].flat().sort()).toEqual(capped.sort());
  });

  // THE DENIES ARE A CLOSED LIST: the roles that deploy, the other environment's API and domain,
  // another environment's tag value, and, on dev's side alone, production's names.
  it.each(ENVS)('%s: denies what the file is known to deny, and nothing else', (env) => {
    const denies = policy(env).filter((s) => s.Effect === 'Deny');
    expect(denies.map((s) => s.Sid).sort()).toEqual(
      [
        'KeepTheClusterTag',
        'KeepThePoolTag',
        'KeepTheEnvironmentTagKey',
        'NotTheOtherApi',
        'NotTheRolesThatDeploy',
        ...(env === 'dev' ? ['NotProductionsNames'] : []),
      ].sort(),
    );
    const named = (sid: string) => [denies.find((s) => s.Sid === sid)?.Resource].flat().map(String);
    // No hyphen after `cfn-exec`: the shared role that preceded the split matches too.
    expect(named('NotTheRolesThatDeploy')).toEqual([
      'arn:aws:iam::*:role/quirenote-backend-cfn-exec*',
      'arn:aws:iam::*:role/quirenote-backend-deploy-*',
    ]);
    if (env === 'dev')
      for (const r of named('NotProductionsNames')) expect(r).toMatch(/quirenote-backend-user-p\*/);
  });

  // A Deny keyed on a request tag fires only when the request carries one: under `IfExists` it would
  // also refuse every update that sends no tag at all.
  it.each(ENVS)('%s: refuses another environment’s tag value, never an untagged request', (env) => {
    for (const sid of ['KeepTheClusterTag', 'KeepThePoolTag']) {
      const c = policy(env).find((s) => s.Sid === sid)?.Condition;
      expect([sid, Object.keys(c ?? {}).sort()]).toEqual([sid, ['Null', 'StringNotEquals']]);
      expect([sid, c?.Null?.['aws:RequestTag/env']]).toEqual([sid, 'false']);
    }
  });

  // EVERY SCOPE IS THE CONTRACT: each file's tag values and name patterns, read back statement by
  // statement, so a value moved into the other environment's set fails here.
  const SCOPE = {
    dev: {
      clusters: ['dev', 'archive'],
      pool: 'dev',
      names: 'quirenote-backend-*',
      otherApi: 'oqc0gthoh3',
      domain: 'api.dev.quirenote.com',
      otherDomain: 'api.quirenote.com',
    },
    prod: {
      clusters: ['prod'],
      pool: 'prod',
      names: 'quirenote-backend-user-p*',
      otherApi: 'a0lld5l0ye',
      domain: 'api.quirenote.com',
      otherDomain: 'api.dev.quirenote.com',
    },
  };
  it.each(ENVS)('%s: scopes clusters, pools, names and the API to its own environment', (env) => {
    const want = SCOPE[env];
    const sid = (id: string) => {
      const s = policy(env).find((x) => x.Sid === id);
      if (s === undefined) throw new Error(`${env}: no ${id}`);
      return s;
    };
    expect(sid('Database').Condition).toEqual({
      StringEquals: { 'aws:ResourceTag/env': want.clusters },
    });
    expect(sid('CreateOwnCluster').Condition).toEqual({
      StringEquals: { 'aws:RequestTag/env': want.clusters },
    });
    // CREATE-TIME ONLY: a resource that carries no `env` yet. Without the `Null` key it retags the
    // other environment's cluster into this one. Its own statement, so the create keeps no such key.
    expect([sid('TagANewCluster').Action, sid('TagANewCluster').Condition]).toEqual([
      'dsql:TagResource',
      {
        StringEquals: { 'aws:RequestTag/env': want.clusters },
        Null: { 'aws:ResourceTag/env': 'true' },
      },
    ]);
    expect(sid('KeepTheClusterTag').Condition?.StringNotEquals).toEqual({
      'aws:RequestTag/env': want.clusters,
    });
    expect(sid('Identity').Condition).toEqual({
      StringEquals: { 'aws:ResourceTag/env': want.pool },
    });
    expect([sid('CreateOwnPool').Action, sid('CreateOwnPool').Condition]).toEqual([
      'cognito-idp:CreateUserPool',
      { StringEquals: { 'aws:RequestTag/env': want.pool } },
    ]);
    expect([sid('TagANewPool').Action, sid('TagANewPool').Condition]).toEqual([
      'cognito-idp:TagResource',
      {
        StringEquals: { 'aws:RequestTag/env': want.pool },
        Null: { 'aws:ResourceTag/env': 'true' },
      },
    ]);
    expect(sid('KeepThePoolTag').Condition?.StringNotEquals).toEqual({
      'aws:RequestTag/env': want.pool,
    });
    for (const id of [
      'Function',
      'RolesTheStackOwns',
      'ReadTagAndPassStackRoles',
      'Logs',
      'Alarms',
      'Schedule',
    ]) {
      // EVERY element: a `*` listed beside the pattern would otherwise pass unseen.
      for (const r of [sid(id).Resource].flat().map(String))
        expect([id, r, r.endsWith(`:${want.names}`) || r.endsWith(`/${want.names}`)]).toEqual([
          id,
          r,
          true,
        ]);
    }
    const other = [sid('NotTheOtherApi').Resource].flat().map(String).join(' ');
    expect(other).toContain(`/apis/${want.otherApi}`);
    expect(other).toContain(`/domainnames/${want.otherDomain}`);
    expect(other).not.toContain(`/apis/${SCOPE[env === 'dev' ? 'prod' : 'dev'].otherApi}`);
    const own = [sid('HttpApi').Resource]
      .flat()
      .map(String)
      .filter((r) => r.includes('/domainnames/'));
    for (const r of own) expect(r).toContain(want.domain);
  });

  it.each(ENVS)('%s: holds each boundary to its environment’s tag values and names', (env) => {
    const want = SCOPE[env];
    const statements = (
      JSON.parse(readFileSync(boundaryFile(env), 'utf8')) as {
        Statement: { Sid: string; Resource: unknown; Condition?: unknown }[];
      }
    ).Statement;
    const sid = (id: string) => statements.find((s) => s.Sid === id);
    expect(sid('ConnectToDsql')?.Condition).toEqual({
      StringEquals: { 'aws:ResourceTag/env': want.clusters },
    });
    expect(sid('UserPool')?.Condition).toEqual({
      StringEquals: { 'aws:ResourceTag/env': want.pool },
    });
    for (const id of ['WriteOwnLogs', 'InvokeScheduledFunctions'])
      for (const r of [sid(id)?.Resource].flat().map(String))
        expect([id, r.includes(want.names)]).toEqual([id, true]);
    // The archive's one function, which both environments read through: no wider.
    expect(sid('InvokeArchiveCapture')?.Resource).toBe(
      'arn:aws:lambda:eu-north-1:*:function:quirenote-backend-CaptureFunction-*',
    );
    // A start names the state machine by a `!GetAtt`, which the coverage test steps past: the
    // boundary is held here to production's names, and dev starts nothing.
    expect(sid('StartArchiveOperations')?.Resource).toBe(
      env === 'prod'
        ? 'arn:aws:states:eu-north-1:*:stateMachine:quirenote-backend-user-p*'
        : undefined,
    );
  });

  // The role creates or changes no role that lacks ITS OWN environment's boundary.
  it.each(ENVS)('%s: requires its own boundary on every role it creates or changes', (env) => {
    const owns = policy(env).find((s) => s.Sid === 'RolesTheStackOwns');
    expect(owns?.Condition?.ArnLike?.['iam:PermissionsBoundary']).toBe(
      `arn:aws:iam::*:policy/${basename(boundaryFile(env), '.json')}`,
    );
  });

  // Written twice, so a statement they share is held to the same actions in both: the resources
  // and the conditions are where the two differ, by design. Production may carry a statement dev
  // lacks only for a service no type dev deploys uses, which the test above refuses dev.
  it('grants the same actions in every statement the two files share', () => {
    const byId = (env: Env) =>
      new Map(policy(env).map((s) => [s.Sid, [s.Action].flat().map(String).sort()]));
    const dev = byId('dev');
    const prod = byId('prod');
    const shared = [...prod.keys()].filter((sid) => dev.has(sid));
    expect(shared.length).toBeGreaterThan(5);
    for (const sid of shared) expect([sid, dev.get(sid)]).toEqual([sid, prod.get(sid)]);
    const devServices = used('dev');
    const prodOnly = [...prod.keys()].filter((sid) => !dev.has(sid));
    expect(prodOnly).toEqual(['StateMachine']);
    for (const sid of prodOnly)
      for (const action of prod.get(sid) ?? [])
        expect([sid, action, devServices.has(action.split(':')[0])]).toEqual([sid, action, false]);
  });

  // Production's one state machine, by the name the template gives it and by no wider pattern.
  it('lets production deploy its state machine, and dev none', () => {
    const machine = (env: Env) => policy(env).find((s) => s.Sid === 'StateMachine');
    expect(machine('dev')).toBeUndefined();
    expect(machine('prod')).toEqual({
      Sid: 'StateMachine',
      Effect: 'Allow',
      Action: [
        'states:CreateStateMachine',
        'states:DescribeStateMachine',
        'states:UpdateStateMachine',
        'states:DeleteStateMachine',
        'states:TagResource',
        'states:UntagResource',
        'states:ListTagsForResource',
      ],
      Resource: 'arn:aws:states:eu-north-1:*:stateMachine:quirenote-backend-user-p*',
    });
  });

  // The doc explains; the files are what IAM holds. A policy in the doc would be a third copy.
  it('is held in the files the doc points at, and in no JSON block of the doc', () => {
    const doc = readFileSync(join(REPO, 'infra/docs/role-cfn-exec.md'), 'utf8');
    for (const env of ENVS) expect(doc).toContain(`infra/iam/${basename(execRoleFile(env))}`);
    const blocks = doc.split(/^```/m).filter((b, i) => i % 2 === 1 && b.startsWith('json'));
    for (const b of blocks) expect(b).not.toContain('"Sid"');
  });
});

describe('the account’s alarms are counted against what CloudWatch bills nothing for', () => {
  const ALARM = 'AWS::CloudWatch::Alarm';
  const FREE_TIER_ALARMS = 10;

  it('deploys six from the archive stack', () => {
    expect(idsOfType(archive, ALARM).sort()).toEqual([
      'AlertChannelAlarm',
      'BackupAgeAlarm',
      'DlqAlarm',
      'ErrorAlarm',
      'SilenceAlarm',
      'UnexplainedQuoteAlarm',
    ]);
  });

  it('deploys fourteen more from the user stack', () => {
    expect(idsOfType(user, ALARM).sort()).toEqual([
      'ArchiveReaderRefusedAlarm',
      'BackupFreshnessErrorAlarm',
      'BackupFreshnessSilenceAlarm',
      'PoolUsageErrorAlarm',
      'PoolUsageSilenceAlarm',
      'PoolUsersAlarm',
      'PurgeErrorAlarm',
      'PurgeSilenceAlarm',
      'RateAgeAlarm',
      'RateAheadErrorAlarm',
      'RateAheadSilenceAlarm',
      'SweepErrorAlarm',
      'SweepSilenceAlarm',
      'UserBackupAgeAlarm',
    ]);
  });

  it('lists its metrics directly and holds every alarm at standard resolution', () => {
    for (const t of [archive, user])
      for (const id of idsOfType(t, ALARM)) {
        expect([id, t.Resources[id].Properties?.Metrics]).toEqual([id, undefined]);
        expect([id, (t.Resources[id].Properties?.Period ?? 0) >= 60]).toEqual([id, true]);
      }
  });

  it('is ten past the ten, which the Alerting decision takes knowingly', () => {
    const deployed = [archive, user].flatMap((t) => idsOfType(t, ALARM));
    expect(deployed.length - FREE_TIER_ALARMS).toBe(10);
  });
});

// SAM PARSES AS YAML 1.1 AND THIS SUITE AS 1.2, so an unquoted `OFF` or `on` is a boolean to the
// deploy and a string to every assertion here. This 1.1 also takes `y`/`n`, which SAM does not.
describe('both templates read the same under YAML 1.1, which SAM parses, as under 1.2', () => {
  it.each(['template.yaml', 'template-user.yaml'])('%s', (name) => {
    const asSam = templateDoc(name, { version: '1.1' });
    expect(asSam.errors).toEqual([]);
    expect(asSam.toJS()).toEqual(templateDoc(name).toJS());
  });
});

type Step = {
  name?: string;
  id?: string;
  if?: string;
  'continue-on-error'?: boolean;
  run?: string;
  shell?: string;
  uses?: string;
  with?: Record<string, string>;
  env?: Record<string, string>;
};
type Concurrency = { group?: string; 'cancel-in-progress'?: boolean; queue?: string };
type Job = {
  needs?: string | string[];
  if?: string;
  'timeout-minutes'?: number;
  permissions?: Record<string, string>;
  environment?: { name?: string };
  concurrency?: Concurrency;
  outputs?: Record<string, string>;
  defaults?: { run?: { shell?: string } };
  steps?: Step[];
};
type Workflow = {
  on: {
    push?: { branches?: string[]; paths?: string[] };
    workflow_dispatch?: {
      inputs?: Record<string, { options?: string[]; required?: boolean; default?: string }>;
    };
  };
  concurrency?: Concurrency;
  permissions?: Record<string, string>;
  defaults?: { run?: { shell?: string } };
  jobs: Record<string, Job>;
};

type Action = {
  inputs?: Record<string, { required?: boolean; default?: string }>;
  outputs?: Record<string, { value?: string }>;
  runs: { using?: string; steps?: Step[] };
};

const workflow = (file: string) =>
  parseDocument(readFileSync(join(REPO, '.github/workflows', file), 'utf8')).toJS() as Workflow;

const REF_TO_ENV = "${{ github.ref_name == 'main' && 'prod' || 'dev' }}";

// From PowerShell, `bash` on win32 is WSL's launcher; Git's own MSYS bash is the one to run.
const BASH =
  process.platform === 'win32'
    ? join(
        execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(),
        '../../../usr/bin/bash.exe',
      )
    : 'bash';

/** GitHub's self-repository prefix: it resolves an action from THIS repository at the commit the
 *  run is on, with no checkout — which is what lets the gated migration job hold the property
 *  `migrate.yml` has always held, that nothing from the ref reaches the cluster. */
const SELF = '$/';
const INVOKE_ACTION = '.github/actions/invoke-migration';
const ACTION_FILE = `${INVOKE_ACTION}/action.yml`;

const actionText = (path: string) => readFileSync(join(REPO, path), 'utf8');
const action = (path: string) => parseDocument(actionText(path)).toJS() as Action;

/** A job's steps with every self-repository action flattened into the steps it runs.
 *
 *  An assertion about what a JOB does has to look through the call, or moving a step into an action
 *  silently empties it — which is the whole risk of this refactor. TOLERANT OF A MISSING FILE ON
 *  PURPOSE: a throw here happens at collection time and reddens every unrelated assertion in this
 *  file with one message about `readFileSync`. The tolerance is not a hole, because
 *  `every self-repository reference resolves` below asserts the file is there. */
const resolvedSteps = (job?: Job): Step[] =>
  (job?.steps ?? []).flatMap((step) => {
    if (!step.uses?.startsWith(SELF)) return [step];
    const file = `${step.uses.slice(SELF.length)}/action.yml`;
    return existsSync(join(REPO, file)) ? (action(file).runs.steps ?? []) : [step];
  });

const selfCalls = (job?: Job) =>
  (job?.steps ?? []).filter((s) => s.uses === `${SELF}${INVOKE_ACTION}`);

describe('deploy-backend.yml deploys one stack set per branch', () => {
  const wf = workflow('deploy-backend.yml');
  const steps = wf.jobs.deploy.steps ?? [];
  // The bundle and its smoke test run in `build`, the job with no token; `deploy` ships them.
  const built = wf.jobs.build.steps ?? [];
  const deploys = steps.filter((s) => s.run?.includes('sam deploy'));

  it('fires on both branches', () => {
    expect(wf.on.push?.branches).toEqual(['dev', 'main']);
  });

  // `.github/**` WHOLE, as the frontend's filter skips `**/*.md`: narrowed to a list, a push that
  // touches only `.github/WORKFLOWS.md` matches no workflow and runs no gate at all.
  it('fires on every file under .github, and takes no path back out', () => {
    expect(wf.on.push?.paths).toContain('.github/**');
    // No `!` pattern at all: one aimed elsewhere can still reach `.github`, as `!.*/**` does.
    expect(wf.on.push?.paths?.filter((p) => p.startsWith('!'))).toEqual([]);
  });

  it('takes its environment from the ref rather than a literal', () => {
    expect(wf.jobs.deploy.environment?.name).toBe(REF_TO_ENV);
  });

  // THE WHOLE RUN, AND IT QUEUES, for the reasons `deploy-backend.yml` gives beside `concurrency:`;
  // without `queue: max` the default `single` cancels the pending run when another arrives.
  it('serialises the whole run per branch, and queues rather than dropping', () => {
    expect(wf.concurrency?.group).toContain('github.ref_name');
    expect(wf.concurrency?.['cancel-in-progress']).toBe(false);
    expect(wf.concurrency?.queue).toBe('max');
    // The deploy job must not carry one of its own: a second group would let the run finish its
    // deploy and release nothing, which is the shape this test exists to refuse.
    expect(wf.jobs.deploy.concurrency).toBeUndefined();
  });

  // A RUNNER WITH NO CLIENT TIMEOUT NEEDS THE JOB TO CARRY ONE. `--cli-read-timeout 0` leaves
  // Lambda's 900s as the only bound and Actions cannot see it, so a hung invoke would hold the
  // cluster's group — and the repair dispatch behind it — for the 360-minute default.
  // EVERY JOB THAT CALLS THE ACTION, not just the gated one — the `deploy` job runs the plan and
  // holds the workflow-level group while it does, so a hung invoke there queues every later push
  // on the branch behind it for the six-hour default.
  it('bounds every job that invokes the runner, well under the 360-minute default', () => {
    const jobs: [string, Job][] = [
      ['deploy-backend deploy', wf.jobs.deploy],
      ['deploy-backend migrate', wf.jobs.migrate],
      ['migrate.yml migrate', workflow('migrate.yml').jobs.migrate],
    ];
    for (const [name, job] of jobs) {
      const minutes = job['timeout-minutes'] ?? 0;
      expect([name, minutes > 30 && minutes < 360]).toEqual([name, true]);
    }
  });

  it('deploys the user stack FIRST, unconditionally, and the archive off main only', () => {
    expect(deploys).toHaveLength(2);
    // IN DOCUMENT ORDER, and that is the assertion: the archive deploy DELETES the old
    // migration function, so running it before the user stack exists opens a window in
    // which `migrate.yml` resolves no function at all.
    const [userStack, archiveStack] = deploys;

    expect(userStack.run).toContain('--template-file template-user.yaml');
    expect(userStack.run).toContain('quirenote-backend-user-');
    expect(userStack.if).toBeUndefined();

    expect(archiveStack.run).not.toContain('template-user.yaml');
    expect(archiveStack.run).toContain('--stack-name quirenote-backend');
    expect(archiveStack.run).not.toContain('quirenote-backend-user-');
    // The OPERATOR, not the operands: `== 'main'` names the same two and inverts the
    // rule, so the archive would deploy from `main` alone and the two branches would stop
    // touching disjoint stacks — silently.
    expect(archiveStack.if).toBe("github.ref_name != 'main'");
  });

  // ONE PREFIX PER ENVIRONMENT, and each deploy role writes under its own alone. `sam deploy` skips
  // an upload whose md5-named key already exists, and `main` ships the bundles `dev` shipped, so in
  // one shared namespace a dev job could plant the object a production deploy then reuses.
  it("uploads each stack's artifacts under its own environment's prefix", () => {
    expect(deploys).toHaveLength(2);
    for (const step of deploys) {
      expect([step.name, step.run?.match(/--s3-prefix "\$\{ENVIRONMENT\}"/g)?.length]).toEqual([
        step.name,
        1,
      ]);
      expect([step.name, step.env?.ENVIRONMENT]).toEqual([step.name, REF_TO_ENV]);
    }
  });

  // ONE EXECUTION ROLE PER ENVIRONMENT, picked by the same rule as the prefix and the deploy role:
  // a literal name would hand both branches the same role, which is what `infra/iam/` splits.
  it("hands CloudFormation its own environment's execution role", () => {
    expect(deploys).toHaveLength(2);
    for (const step of deploys)
      expect([
        step.name,
        step.run?.match(
          /--role-arn "arn:aws:iam::\$\{AWS_ACCOUNT_ID\}:role\/quirenote-backend-cfn-exec-\$\{ENVIRONMENT\}"/g,
        )?.length,
      ]).toEqual([step.name, 1]);
  });

  it('bundles an entry point for every handler the templates declare', () => {
    const bundle = built.find((s) => s.run?.includes('esbuild'));
    const entries = [archive, user].flatMap(handlers).map((h) => h.replace(/\.handler$/, ''));
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries)
      expect([entry, bundle?.run?.includes(entry)]).toEqual([entry, true]);
  });

  it('inlines the domain package rather than externalising it', () => {
    const bundle = built.find((s) => s.run?.includes('esbuild'));
    expect(bundle?.run).toContain('--bundle');
    // `--packages=external` externalises anything that LOOKS like a package path, and the only
    // exceptions are subpath imports beginning `#` and tsconfig `paths` remappings. A package
    // NAME is neither, so the flag would leave `@quirenote/core` as a bare require against a
    // node_modules Lambda never receives — a deploy that only fails at the first invocation.
    // `--external:pg-native` is the one exclusion, and it is named rather than swept.
    expect(bundle?.run).not.toContain('--packages=external');
    expect(bundle?.run).toContain('--external:pg-native');
  });

  it('smoke-tests every handler the templates declare, and copies each one in', () => {
    const smoke = built.find((s) => s.run?.includes('bundle-check'));
    const entries = [archive, user].flatMap(handlers).map((h) => h.replace(/\.handler$/, ''));
    expect(smoke).toBeDefined();
    for (const entry of entries) {
      expect([entry, smoke?.run?.includes(`dist/${entry}.js`)]).toEqual([entry, true]);
      expect([entry, smoke?.run?.includes(`require('./${entry}.js')`)]).toEqual([entry, true]);
    }
  });

  it('resolves the environment once, for both the credentials and the stack', () => {
    const [userStack] = deploys;
    expect(userStack.env?.ENVIRONMENT).toBe(wf.jobs.deploy.environment?.name);
    expect(userStack.run).toContain('--parameter-overrides');
    expect(userStack.run).toContain('"Environment=${ENVIRONMENT}"');
    expect(userStack.run).toContain('"OpenRegistration=');
  });

  // Read off the archive's stack before the user deploy, on `main` too, where the archive exists
  // though it is not deployed.
  it('reads the archive cluster identifier off the archive stack, before the user deploy, and fails on none', () => {
    const read = steps.find((s) => s.run?.includes("OutputKey=='ClusterIdentifier'"));
    expect(read).toBeDefined();
    const [userStack] = deploys;
    expect(steps.indexOf(read as Step)).toBeLessThan(steps.indexOf(userStack));
    // The archive's own name, which `quirenote-backend-user-` is not.
    expect(read?.run).toMatch(/--stack-name quirenote-backend(?!-)/);
    expect(read?.run).not.toContain('quirenote-backend-user-');
    // A filter matching no output prints nothing, a stack with no outputs prints `None`.
    expect(read?.run).toMatch(/\[ -z "\$\w+" \] \|\| \[ "\$\w+" = "None" \]/);
    expect(read?.run).toContain('exit 1');
    expect(read?.if).toBeUndefined();
    expect(read?.['continue-on-error']).toBeUndefined();
    // Handed on as a step output the deploy reads into its environment, then into the override.
    expect(read?.id).toBeDefined();
    expect(read?.run).toContain('>> "$GITHUB_OUTPUT"');
    expect(userStack.env?.ARCHIVE_CLUSTER_ID).toBe(`\${{ steps.${read?.id}.outputs.cluster-id }}`);
    expect(userStack.run).toContain('"ArchiveClusterId=${ARCHIVE_CLUSTER_ID}"');
  });

  // The same read for the capture function's name, which the diagnosis route invokes.
  it('reads the capture function name off the archive stack, before the user deploy, and fails on none', () => {
    const [read] = steps.filter((s) => s.run?.includes("OutputKey=='FunctionName'"));
    const [userStack] = deploys;
    expect(steps.indexOf(read)).toBeLessThan(steps.indexOf(userStack));
    expect(read.run).toMatch(/--stack-name quirenote-backend(?!-)/);
    expect(read.run).toMatch(/\[ -z "\$\w+" \] \|\| \[ "\$\w+" = "None" \]/);
    expect(read.run).toContain('exit 1');
    expect(read.if).toBeUndefined();
    expect(read['continue-on-error']).toBeUndefined();
    expect(read.id).toBeDefined();
    expect(read.run).toContain('>> "$GITHUB_OUTPUT"');
    expect(userStack.env?.CAPTURE_FUNCTION_NAME).toBe(
      `\${{ steps.${read.id}.outputs.function-name }}`,
    );
    expect(userStack.run).toContain('"CaptureFunctionName=${CAPTURE_FUNCTION_NAME}"');
  });

  // The cluster's re-check, for the capture's name: a replaced function takes a new suffix, and the
  // user stack's grant and variable would name the old one.
  describe('reads the capture function name again once the archive has deployed', () => {
    const reads = steps.filter((s) => s.run?.includes("OutputKey=='FunctionName'"));
    const [first, again] = reads;
    const [, archiveStack] = deploys;
    const clusterAgain = steps.filter((s) => s.run?.includes("OutputKey=='ClusterIdentifier'"))[1];

    it('follows the cluster re-check, on the archive deploy’s own outcome, against the first read', () => {
      expect(reads).toHaveLength(2);
      expect(steps.indexOf(again)).toBe(steps.indexOf(clusterAgain) + 1);
      expect(again.if).toBe(`steps.${archiveStack.id}.outcome == 'success'`);
      expect(again.env?.GIVEN).toBe(`\${{ steps.${first.id}.outputs.function-name }}`);
      expect(again['continue-on-error']).toBeUndefined();
    });

    const run = (answered: string) => {
      const script = again?.run;
      if (script === undefined) throw new Error('no step reads the capture name a second time');
      const stub = `aws() { printf '%s\\n' "${answered}"; }\n`;
      try {
        execFileSync(BASH, ['--noprofile', '--norc', '-e', '-c', stub + script], {
          env: { ...process.env, GIVEN: CAPTURE_NAME },
          encoding: 'utf8',
          stdio: 'pipe',
        });
        return 0;
      } catch (err) {
        const status = (err as { status?: unknown }).status;
        if (typeof status !== 'number') throw err;
        return status;
      }
    };

    it('passes when the archive still answers the name the user stack was given', () => {
      expect(run(CAPTURE_NAME)).toBe(0);
    });

    it('fails when the archive answers another', () => {
      expect(run('quirenote-backend-CaptureFunction-Other')).not.toBe(0);
    });

    it('fails when the archive answers none', () => {
      expect(run('None')).not.toBe(0);
    });
  });

  // THE USER STACK WAS GIVEN THE IDENTIFIER READ BEFORE THE ARCHIVE DEPLOYED, so a run whose archive
  // deploy replaced the cluster fails rather than leave the view function reading a retained one.
  // Run, not read: the step under `bash -e`, with `aws` answering an identifier.
  describe('reads the archive cluster identifier again once the archive has deployed', () => {
    const reads = steps.filter((s) => s.run?.includes("OutputKey=='ClusterIdentifier'"));
    const [first, again] = reads;
    const [, archiveStack] = deploys;

    it('follows the archive deploy, on that deploy’s own outcome, against the first read', () => {
      expect(reads).toHaveLength(2);
      expect(steps.indexOf(again)).toBe(steps.indexOf(archiveStack) + 1);
      expect(again.if).toBe(`steps.${archiveStack.id}.outcome == 'success'`);
      expect(again.env?.GIVEN).toBe(`\${{ steps.${first.id}.outputs.cluster-id }}`);
      expect(again['continue-on-error']).toBeUndefined();
    });

    // The exit status, and nothing else: a missing step or a bash that never ran throws.
    const run = (answered: string) => {
      const script = again?.run;
      if (script === undefined) throw new Error('no step reads the identifier a second time');
      const stub = `aws() { printf '%s\\n' "${answered}"; }\n`;
      try {
        execFileSync(BASH, ['--noprofile', '--norc', '-e', '-c', stub + script], {
          env: { ...process.env, GIVEN: 'abc123' },
          encoding: 'utf8',
          stdio: 'pipe',
        });
        return 0;
      } catch (err) {
        const status = (err as { status?: unknown }).status;
        if (typeof status !== 'number') throw err;
        return status;
      }
    };

    it('passes when the archive still answers the identifier the user stack was given', () => {
      expect(run('abc123')).toBe(0);
    });

    it('fails when the archive answers another', () => {
      expect(run('def456')).not.toBe(0);
    });

    it('fails when the archive answers none', () => {
      expect(run('None')).not.toBe(0);
    });
  });

  // A `RoleName` needs `CAPABILITY_NAMED_IAM`; the user stack keeps the narrower flag, so a
  // fixed-name role arriving there fails its deploy.
  it('acknowledges the named reader role on the archive deploy, and on that deploy alone', () => {
    const [userStack, archiveStack] = deploys;
    expect(archiveStack.run).toContain('--capabilities CAPABILITY_NAMED_IAM');
    expect(userStack.run).toContain('--capabilities CAPABILITY_IAM \\');
    expect(userStack.run).not.toContain('CAPABILITY_NAMED_IAM');
    expect(JSON.stringify(user.Resources)).not.toContain('"RoleName"');
    expect(JSON.stringify(archive.Resources)).toContain('"RoleName"');
  });

  it('passes every parameter the user template has no default for', () => {
    const [userStack] = deploys;
    const required = Object.entries(user.Parameters ?? {})
      .filter(([, p]) => !('Default' in p))
      .map(([name]) => name);
    expect(required).toContain('AuthCertificateArn');
    for (const name of required) {
      expect([name, userStack.run?.includes(`"${name}=`)]).toEqual([name, true]);
    }
  });

  // `sam deploy` SENDS `UsePreviousValue` FOR EVERY PARAMETER IT IS NOT PASSED, so an edit to a
  // default it never submits deploys green and never lands. Read off the text: a submission behind
  // an `if`, as the Google pair's is, counts as one.
  it('names every parameter either template gives a default in the deploy that ships it', () => {
    const [userStack, archiveStack] = deploys;
    const stacks = [
      ['template-user.yaml', user, userStack],
      ['template.yaml', archive, archiveStack],
    ] as const;
    for (const [file, template, step] of stacks)
      for (const [name, p] of Object.entries(template.Parameters ?? {}))
        if ('Default' in p)
          expect([file, name, step.run?.includes(`"${name}=`)]).toEqual([file, name, true]);
  });

  // AND A PARAMETER WITH A DEFAULT IS PASSED ONLY WHEN IT HAS A VALUE. `sam deploy`
  // refuses an empty one — "not a valid format", and the command dies before making a
  // single AWS call — so a template `Default: ''` does not make an unset secret a
  // supported state on its own. Nothing but the argument list can fix it: the parser that
  // refuses is the CLI's rather than CloudFormation's. A parameter passed only as values the
  // template allows needs no guard, since a literal cannot be empty — the Google switch.
  it('guards an optional parameter instead of passing it empty', () => {
    const [userStack] = deploys;
    const optional = Object.entries(user.Parameters ?? {}).filter(([, p]) => 'Default' in p);
    expect(optional.length).toBeGreaterThan(0);
    for (const [name, p] of optional) {
      if (!userStack.run?.includes(`"${name}=`)) continue;
      const passed = [...userStack.run.matchAll(new RegExp(`"${name}=([^"]*)"`, 'g'))];
      if (passed.every(([, value]) => p.AllowedValues?.includes(value))) continue;
      const variable = name.replace(/(?!^)([A-Z])/g, '_$1').toUpperCase();
      expect([name, userStack.run.includes(`-n "$${variable}"`)]).toEqual([name, true]);
    }
  });

  // THREE ARMS: both halves switch Google on, neither switches it off — left out, the switch keeps
  // its previous value — and ONE HALF FAILS THE RUN, or a misspelt secret turns Google off, green.
  it('switches Google on with both halves, fails on one, and switches it off on neither', () => {
    const [userStack] = deploys;
    const lines = (userStack.run ?? '').split('\n').map((line) => line.trim());
    const start = lines.indexOf(
      'if [ -n "$GOOGLE_CLIENT_ID" ] && [ -n "$GOOGLE_CLIENT_SECRET" ]; then',
    );
    expect(start).toBeGreaterThanOrEqual(0);
    const block = lines.slice(start + 1, lines.indexOf('fi', start));
    const half = block.indexOf(
      'elif [ -n "$GOOGLE_CLIENT_ID" ] || [ -n "$GOOGLE_CLIENT_SECRET" ]; then',
    );
    const neither = block.indexOf('else');
    expect([half >= 0, neither > half]).toEqual([true, true]);
    const on = block.slice(0, half).join('\n');
    const failing = block.slice(half + 1, neither).join('\n');
    const off = block.slice(neither + 1).join('\n');
    expect(on).toContain('"GoogleSignIn=enabled"');
    expect(on).toContain('"GoogleClientId=${GOOGLE_CLIENT_ID}"');
    expect(on).toContain('"GoogleClientSecret=${GOOGLE_CLIENT_SECRET}"');
    expect(failing).toMatch(/^exit 1$/m);
    expect(failing).not.toContain('overrides');
    expect(off).toContain('"GoogleSignIn=disabled"');
    expect(off).not.toContain('GoogleClient');
  });
});

// A CHANGE SET DOES NOT COUNT THE STACK `Description` AS A CHANGE, and `sam deploy` has no other
// route: a commit that changes only that text gets back "No updates are to be performed",
// `--no-fail-on-empty-changeset` reports that as success, and the deploy cannot tell "nothing
// needed deploying" from "what I shipped is not what is deployed". A `Metadata` key and a
// parameter default are refused the same way; an added `Output` is not, its change set being
// created rather than refused. What repairs a refused one is `update-stack`, which is not a change
// set and applies the same body — so the failure this block pins is one somebody can act on.
describe('a deploy that did not land its description fails the run', () => {
  const wf = workflow('deploy-backend.yml');
  const steps = wf.jobs.deploy.steps ?? [];
  const deploys = steps.filter((s) => s.run?.includes('sam deploy'));
  // By the property it reads: the archive's identifier is read with `describe-stacks` as well.
  const check = steps.find((s) => s.run?.includes("--query 'Stacks[0].Description'"));
  // The shipped side is computed in `build`, where `yaml` is installed, one file per template.
  const built = wf.jobs.build.steps ?? [];
  const written = built.find((s) => s.run?.includes('.toJS().Description'));

  it('reads each stack back after both deploys, and fails on one that did not land', () => {
    expect(check).toBeDefined();
    // AFTER THE SHIPMENT, and that is the assertion rather than mere presence: read before
    // `sam deploy`, the comparison is against the stack the PREVIOUS run left, so it reddens on
    // every commit that changes the Description — the ones the deploy does land included — and
    // can never say that what THIS run shipped arrived.
    const shipped = steps.map((s) => s.run?.includes('sam deploy') ?? false).lastIndexOf(true);
    expect(shipped).toBeGreaterThanOrEqual(0);
    expect(steps.indexOf(check as Step)).toBeGreaterThan(shipped);
    // BOTH STACKS, each against the template that deploys it: the user stack carries the same
    // defect, and carries it in both environments.
    expect(check?.run).toContain('template-user.yaml');
    expect(check?.run).toContain('quirenote-backend-user-');
    // The archive's own name, which `quirenote-backend-user-` is not: a `-` after it is the user
    // stack, and a test that took the prefix would pass with the archive never read.
    expect(check?.run).toMatch(/quirenote-backend(?!-)/);
    expect(check?.run).toContain('template.yaml');
    // THE PROPERTY ON BOTH SIDES, not merely the two calls: read any other scalar off the stack,
    // or take `.toJS().Metadata` off the template, and every other assertion here still passes.
    // The shipped side crosses jobs as a file named after its template, the same `$2` the check
    // takes, carried by the artifact the deploy downloads.
    expect(check?.run).toContain("--query 'Stacks[0].Description'");
    expect(written?.run).toContain('for t in template-user.yaml template.yaml');
    expect(written?.run).toContain('> "shipped/$t.description"');
    expect(check?.run).toContain('shipped=$(cat "shipped/$2.description")');
    const upload = built.find((s) => s.uses?.startsWith('actions/upload-artifact'));
    expect(upload?.with?.path).toContain('infra/shipped');
    expect(upload?.with?.path).toContain('infra/dist');
    // AND THE MISMATCH MUST FAIL, not merely be printed: a step that read both strings and exited
    // 0 would satisfy every assertion above it.
    expect(check?.run).toMatch(/if \[ "\$shipped" != "\$deployed" \]/);
    expect(check?.run).toContain('exit 1');
    // The repair it prints must take the archive's fixed-name role, which `CAPABILITY_IAM` refuses.
    expect(check?.run).toContain('--capabilities CAPABILITY_NAMED_IAM CAPABILITY_AUTO_EXPAND');
  });

  it('takes the environment the deploy resolved, and carries no condition and no continue-on-error', () => {
    // THE SAME EXPRESSION THE JOB'S ENVIRONMENT AND THE USER DEPLOY RESOLVE, pinned as theirs
    // are: drifted, a `main` run deploys the prod stack and reads the dev one back — in sync, so
    // the step prints its success line and certifies the stale stack it exists to catch.
    expect(check?.env?.ENVIRONMENT).toBe(REF_TO_ENV);
    // AND NO `if:` ON THE STEP. `github.ref_name != 'main'` here looks like the archive's own
    // rule and is not: it would drop the USER arm on `main`, leaving the prod stack read by
    // nothing. That rule belongs to the archive arm alone, inside the run.
    expect(check?.if).toBeUndefined();
    // Nor anything that turns the red step green.
    expect(check?.['continue-on-error']).toBeUndefined();
  });

  it('checks the archive off the deploy that shipped it, not off a second copy of its condition', () => {
    // `main` ships no archive, so a restated `github.ref_name != 'main'` here is one edit from
    // comparing production's tree against a stack `dev` deployed. Read off the step's outcome,
    // the two cannot disagree: a skipped deploy is a skipped check.
    expect(deploys).toHaveLength(2);
    const [, archiveStack] = deploys;
    expect(archiveStack.id).toBeDefined();
    // THE POLARITY, not merely the reference: `= success && check` reads the archive exactly when
    // it was NOT deployed, and satisfies a test that only asked for the outcome by name.
    expect(check?.run).toMatch(
      new RegExp(`steps\\.${archiveStack.id}\\.outcome \\}\\}" != success \\] \\|\\| check`),
    );
  });
});

// SHAPES NO DEPLOY COULD MAKE GREEN, AND SHAPES IT WOULD NOT ACCEPT AT ALL. CloudFormation stored
// a literal `?` where the template it was given carried an em dash; and where a template has no
// `Description` at all, the check's shipped side computes an empty string while the deployed side
// prints `None`. Either way it compares text that can never match, with no body to re-submit that
// would fix it. The other half is AWS's own rule for the field — a literal string of at most 1024
// bytes, taking no parameter and no function — so a template breaking that is documented as
// refused before it deploys, and the defect arrives as a failing deploy rather than as a check
// that can never pass. These read the templates because that is where both are settled, which is
// why they are not under the describe above.
describe('both stack descriptions are present, bounded, literal and ASCII', () => {
  const templates = [
    ['template.yaml', archiveDoc, archive],
    ['template-user.yaml', userDoc, user],
  ] as const;

  // THE AFFIRMATIVE HALF, load-bearing rather than decoration: `[...(undefined ?? '')]` is empty,
  // so a template that lost its `Description` SATISFIED the ASCII rule below and left the deploy
  // comparing an empty string against the live text — red on every run afterwards, and the repair
  // that check prints cannot help, there being nothing to re-submit. Only the archive was covered,
  // and then sideways: one test's `toMatch` errors on undefined, another's `docs/` sweep comes back
  // empty. `typeof` rather than a truthiness test, so `Description: 123` names its template instead
  // of throwing `trim is not a function` out of the loop. BYTES, not characters, because that is
  // the unit AWS states the ceiling in and this text is prose that grows.
  it('requires a description that is present and within the 1024-byte limit', () => {
    for (const [file, , template] of templates) {
      const description = template.Description;
      const carried =
        typeof description === 'string' &&
        description.trim().length > 0 &&
        Buffer.byteLength(description, 'utf8') <= 1024;
      expect([file, carried]).toEqual([file, true]);
    }
  });

  // THE NODE AND THE PARSED VALUE AS A PAIR, because they can disagree and only the pair is safe.
  // `toJS()` drops an unknown tag and keeps the value, so `!Sub 'Quirenote ${Environment}'` reads
  // as plain text to anything taking the parsed value alone, and AWS documents this field as
  // taking no function. And with the key written twice — what appending below the block scalar
  // produces — `getIn` returns the FIRST node while `toJS()` returns the LAST, so a tag read on
  // its own would be read off a node the CHECK never reads. Tying them together closes both, and
  // the failure prints the text. `intrinsicAt` throws on a node that is not a scalar, which is the
  // map and the sequence; a number is a scalar and passes here, named by the test above instead.
  // An alias is the one shape whose only signal is that throw.
  it('takes each description from an untagged scalar, the value toJS() returns', () => {
    for (const [file, doc, template] of templates) {
      expect([file, intrinsicAt(doc, 'Description')]).toEqual([
        file,
        { tag: undefined, value: template.Description },
      ]);
    }
  });

  // THE STACK `Description` ALONE: the AlarmDescriptions carry em dashes and CloudWatch stores
  // them, em dashes and all.
  //
  // AN ALLOW-LIST, printable ASCII and `\n`, because a control is a keystroke away and none but the
  // newline is known safe: a more-indented line in a folded scalar keeps its breaks, CloudFormation
  // stores an internal `\n` as given, and the deploy's check compares it equal.
  it('keeps both stack descriptions inside the ASCII the pipeline carries', () => {
    for (const [file, , template] of templates) {
      const outside = [...(template.Description ?? '')].filter(
        (c) => c !== '\n' && (c.charCodeAt(0) < 0x20 || c.charCodeAt(0) > 0x7e),
      );
      expect([file, outside]).toEqual([file, []]);
    }
  });
});

describe('migrate.yml names the stack its target chose', () => {
  const wf = workflow('migrate.yml');
  // THROUGH THE CALL: the invoke now lives in the composite action both workflows use, so a
  // search of the job's own steps would find nothing and every assertion below would be asserting
  // about `undefined`. The assertion bodies are unchanged, but READ WHAT THEY NOW MEASURE — the
  // action's text, where `inputs.*` are the ACTION's inputs, not this workflow's. What couples the
  // two, and what a hard-coded `target: prod` in the call below would break, is pinned by
  // `is called by the dispatch as well, passing every input it takes`; nothing in this block sees
  // it. The environment, the concurrency group and the dispatch inputs are still this file's own.
  const steps = resolvedSteps(wf.jobs.migrate);

  it('resolves the function from a user stack, never the archive', () => {
    const resolve = steps.find((s) => s.run?.includes('--stack-name'));
    expect(resolve?.run).toContain('quirenote-backend-user-');
    // THROUGH `env:` NOW, not substituted into the shell string — the same property this always
    // asserted (the stack is built from the target, never hard-coded), read where it moved.
    expect(Object.values(resolve?.env ?? {})).toContain('${{ inputs.target }}');
  });

  it('runs one target at a time without blocking the other', () => {
    expect(wf.concurrency?.group).toContain('inputs.target');
  });

  it('resolves its environment from the target, never a literal', () => {
    expect(wf.jobs.migrate?.environment?.name).toBe('${{ inputs.target }}');
  });

  it('has no push trigger at all', () => {
    expect(wf.on.push).toBeUndefined();
    expect(wf.on.workflow_dispatch).toBeDefined();
  });

  // ORDER FIRST, ABSENCE SECOND. A `choice` with no `default` preselects its FIRST
  // option, so reordering these makes the safe-by-default target silently become
  // production. The absent `default` is pinned too, because `default: prod` would
  // override the order.
  it('offers dev before prod, and adds no default that would override the order', () => {
    const target = wf.on.workflow_dispatch?.inputs?.target;
    expect(target?.options).toEqual(['dev', 'prod']);
    expect(target).not.toHaveProperty('default');
    expect(target?.required).toBe(true);
  });

  it('offers the bootstrap mode without displacing the harmless default', () => {
    const mode = wf.on.workflow_dispatch?.inputs?.mode;
    expect(mode?.options).toEqual(['rehearse', 'dry-run', 'apply', 'bootstrap']);
    expect(mode?.default).toBe('rehearse');
  });

  it('builds the payload around the address rather than substituting it in', () => {
    const invoke = steps.find((s) => s.run?.includes('aws lambda invoke'));
    expect(invoke).toBeDefined();
    expect(invoke?.run).not.toContain('inputs.email');
    expect(invoke?.run).not.toContain('inputs.mode');
    expect(invoke?.run).toContain('jq -n');
    expect(invoke?.run).toContain('--arg');
    expect(Object.values(invoke?.env ?? {})).toContain('${{ inputs.email }}');
    expect(Object.values(invoke?.env ?? {})).toContain('${{ inputs.mode }}');
  });

  it('fails the run on a teardown that left its schema behind, and names it', () => {
    const invoke = steps.find((s) => s.run?.includes('aws lambda invoke'));
    expect(invoke).toBeDefined();
    expect(invoke?.run).toMatch(/if jq -e '\.teardown\.dropped == false' out\.json/);
    expect(invoke?.run).toMatch(/jq -r '\.teardown\.schema' out\.json/);
    expect(invoke?.run).toMatch(/drop it by hand[^\r\n]*[\r\n]\s*exit 1/);
  });

  // A rehearsal that RAISED carries the orphaned schema's name in its message, and that
  // name reaches an operator only if the step fails.
  it('fails the run when the handler raised', () => {
    const invoke = steps.find((s) => s.run?.includes('aws lambda invoke'));
    expect(invoke).toBeDefined();
    expect(invoke?.run).toMatch(/if jq -e 'has\("FunctionError"\)' invoke\.json/);
    expect(invoke?.run).toMatch(/the migration handler raised[^\r\n]*[\r\n]\s*exit 1/);
  });
});

describe('the deploy plans its migration, and a gated job applies it', () => {
  const wf = workflow('deploy-backend.yml');
  const deploy = wf.jobs.deploy;
  const migrate = wf.jobs.migrate;

  it('ends the deploy with a plan against the stack that deploy just shipped', () => {
    const steps = deploy.steps ?? [];
    const plan = steps[steps.length - 1];
    expect(plan?.uses).toBe(`${SELF}${INVOKE_ACTION}`);
    expect(plan?.id).toBe('plan');
    expect(plan?.with?.mode).toBe('dry-run');
    // THE CLUSTER IT PLANS AGAINST IS THE ONE IT DEPLOYED TO. Unpinned, a plan naming `dev` would
    // gate PROD's apply on dev's pending count — already migrated, so the apply is skipped and
    // production is never migrated at all, with this suite green.
    expect(plan?.with?.target).toBe(deploy.environment?.name);
    // LAST, AND THAT IS THE ASSERTION, not merely present: a plan read before `sam deploy` counts
    // the statements in the bundle the PREVIOUS run shipped, and would gate this run on them.
    const shipped = steps.map((s) => s.run?.includes('sam deploy') ?? false).lastIndexOf(true);
    expect(shipped).toBeGreaterThanOrEqual(0);
    expect(steps.length - 1).toBeGreaterThan(shipped);
  });

  it('carries the pending count out of the job, from that step', () => {
    expect(deploy.outputs?.pending).toBe('${{ steps.plan.outputs.pending }}');
    expect(action(ACTION_FILE).outputs?.pending?.value).toBe('${{ steps.invoke.outputs.pending }}');
  });

  it('needs the deploy, waits on a non-zero count, and rehearses before it applies', () => {
    expect(migrate.needs).toBe('deploy');
    expect(migrate.if).toContain('needs.deploy.outputs.pending');
    expect(migrate.if).toContain("!= '0'");
    // IN DOCUMENT ORDER, and `bootstrap` is asserted absent rather than assumed: it mints a real
    // identity, has no rehearsal, and is the one mode no automatic path may reach.
    expect(selfCalls(migrate).map((s) => s.with?.mode)).toEqual(['rehearse', 'apply']);
  });

  it('serialises on the group a dispatch at the same cluster would take', () => {
    const dispatch = workflow('migrate.yml');
    // TWO EXPRESSIONS, ONE STRING PER CLUSTER. Concurrency group names are repository-wide, so
    // this job and a hand dispatch can never both be running at one database — but only if the
    // two spellings agree once evaluated, which no comparison of the raw text would show.
    const evaluate = (expression: string, target: string) =>
      expression.replaceAll('${{ inputs.target }}', target).replaceAll(REF_TO_ENV, target);
    expect(migrate.concurrency?.group).toContain('migrate-');
    for (const target of ['dev', 'prod']) {
      expect([target, evaluate(migrate.concurrency?.group ?? '', target)]).toEqual([
        target,
        evaluate(dispatch.concurrency?.group ?? '', target),
      ]);
    }
    expect(migrate.concurrency?.['cancel-in-progress']).toBe(false);
  });

  // THE SAME ENVIRONMENT THE DEPLOY RESOLVED: one for the deploy and the apply, since a
  // `migrate-prod` of its own belonged to a rejected design [*User schema and deletes*].
  it('applies against the cluster the deploy resolved, in that same environment', () => {
    expect(deploy.environment?.name).toBe(REF_TO_ENV);
    expect(migrate.environment?.name).toBe(REF_TO_ENV);
    // ONE EXPRESSION FOR THE CLUSTER, so the environment and the stack can never name different
    // ones — a plan against dev gating an apply against prod is the failure this refuses.
    for (const call of selfCalls(migrate)) expect(call.with?.target).toBe(deploy.environment?.name);
  });

  // THE SIGNAL, AND IT GATES NOTHING: a red run is an email governed by a personal setting no test
  // here can read, and an issue is durable, lands in Triage and mentions the owner.
  describe('a failed apply opens an issue, because nobody is watching the run', () => {
    const notify = wf.jobs.notify;
    const step = notify?.steps?.[0];

    // NOT `failure()`: GitHub documents it as true "if any ancestor job fails", and `build` runs
    // the whole suite, so a failing unit test would open an issue. Three clauses, not a literal.
    it('fires on the state it is for, and not on any red run', () => {
      expect(notify?.needs).toEqual(['deploy', 'migrate']);
      const when = notify?.if ?? '';
      expect(when).not.toMatch(/(^|[^.\w])failure\(\)/);
      expect(when).toContain('always()');
      // The stacks deployed — without this, a failing test or a failed plan reads as a migration.
      expect(when).toContain("needs.deploy.result == 'success'");
      // `!= success` rather than `== failure`, because a job CANCELLED while pending on the
      // cluster's group leaves the same state and is not a failure. `skipped` is the healthy one.
      expect(when).toContain("needs.migrate.result != 'success'");
      expect(when).toContain("needs.migrate.result != 'skipped'");
    });

    it('may write an issue and nothing else', () => {
      expect(notify?.permissions).toEqual({ issues: 'write' });
    });

    it('names the run, the repair and the owner', () => {
      expect(step?.run).toContain('gh issue create');
      expect(step?.run).toContain('gh issue comment');
      expect(step?.run).toContain('--label bug');
      expect(step?.run).toContain('migrate.yml');
      expect(Object.keys(step?.env ?? {})).toEqual(expect.arrayContaining(['GH_TOKEN', 'RUN_URL']));
      expect(step?.env?.TARGET).toBe(REF_TO_ENV);
    });

    // EVERY CLUSTER WORD COMES FROM `$TARGET`. `dev` is the continuous branch, so nearly every
    // issue this job ever writes will be a dev one; a body that says "production" regardless is
    // wrong in its first sentence, in the only durable record of the failure.
    it('says which cluster it means, and never hard-codes production', () => {
      // From `marker=`, so the strings set before the `printf` are read too.
      const body =
        step?.run?.slice(step.run.indexOf('marker='), step.run.indexOf('existing=')) ?? '';
      expect(body).not.toMatch(/\bproduction\b/i);
      expect(body).toContain('$TARGET');
    });

    // WHICH STACKS THE RUN DEPLOYED, read off the archive deploy's outcome: `main` ships the user
    // stack alone. Rendered under bash, because shell builds the sentence.
    describe('says which stacks deployed, for the run it reports', () => {
      const deploys = (deploy.steps ?? []).filter((s) => s.run?.includes('sam deploy'));

      it('is handed the archive deploy’s outcome through the deploy job', () => {
        const [, archiveStack] = deploys;
        expect(archiveStack?.id).toBeDefined();
        expect(deploy.outputs?.archive).toBe(`\${{ steps.${archiveStack?.id}.outcome }}`);
        expect(step?.env?.ARCHIVE).toBe('${{ needs.deploy.outputs.archive }}');
      });

      const render = (target: string, archive: string) => {
        const run = step?.run ?? '';
        // Both ends found, or the slice would run the step's `gh` calls too.
        const [from, to] = [run.indexOf('marker='), run.indexOf('existing=')];
        expect([from >= 0, to > from]).toEqual([true, true]);
        const script = run.slice(from, to);
        expect(script).toContain('body=$(');
        return execFileSync(
          BASH,
          ['--noprofile', '--norc', '-e', '-c', `${script}\nprintf '%s' "$body"`],
          {
            env: {
              ...process.env,
              TARGET: target,
              ARCHIVE: archive,
              OWNER: 'owner',
              OUTCOME: 'failure',
              RUN_URL: 'https://example.test/run/1',
              SHA: 'abc123',
              REPO: 'owner/repo',
            },
            encoding: 'utf8',
          },
        );
      };

      it.each([
        ['dev', 'success', 'Both stacks deployed'],
        ['prod', 'skipped', 'The user stack deployed'],
      ])('on %s, with the archive deploy %s: "%s"', (target, archive, says) => {
        const body = render(target, archive);
        expect(body).toContain(
          `${says} this commit, so the handlers of the \`${target}\` user stack run against a schema that has not followed them.`,
        );
        expect(body).toContain(`on \`${target}\` — the apply came back \`failure\``);
        // One sentence about the stacks, and no claim that they changed.
        expect(body.match(/stacks? deployed/gi)).toHaveLength(1);
        expect(body).not.toMatch(/\bupdated\b|\bnew handlers\b/i);
      });
    });

    // A REHEARSAL THE BUDGET REFUSED WAS NEVER JUDGED, and replaying the whole history it can never
    // get further: only an apply, which resumes off the ledger, makes progress from there.
    describe('a rehearse that ran out is not repaired as bad SQL', () => {
      const body =
        step?.run?.slice(step.run.indexOf('body=$('), step.run.indexOf('existing=')) ?? '';
      const says =
        /\bfailed `?rehearse`? means the SQL\b(?:(?![.·] ).){0,30}\b(?:refused|broken)\b/i;
      const retired = [
        'A failed `rehearse` means the SQL itself was refused on a throwaway schema: fix the migration on a branch, and do NOT apply.',
        'a failed `rehearse` means the SQL is broken and must NOT be applied.',
      ];

      it('has an instrument that matches both sentences it retired', () => {
        for (const sentence of retired)
          expect([sentence, says.test(sentence)]).toEqual([sentence, true]);
      });

      it.each([
        ['the notify body', body],
        ['.github/WORKFLOWS.md', readFileSync(join(REPO, '.github/WORKFLOWS.md'), 'utf8')],
      ])('%s no longer says it', (_, text) => {
        expect(text.length).toBeGreaterThan(0);
        expect(text.replace(/\s+/g, ' ')).not.toMatch(says);
      });

      // The refusal's own words, so the operator can match the report to the case.
      it('names the refusal and sends it to apply', () => {
        const refused = body.slice(
          body.indexOf('`was not started`'),
          body.indexOf('`Task timed out`'),
        );
        expect(refused).toContain('`mode: apply`');
        expect(refused).not.toMatch(/do NOT apply/i);
      });

      // THE OTHER TWO KEEP THE OLD RULE: a timeout may be one statement overrunning on its own.
      it('still refuses an apply after a timeout and after refused SQL', () => {
        expect(body).toMatch(/`Task timed out`[^.]{0,200}do NOT apply/);
        expect(body).toMatch(/SQL the cluster refused[^]{0,120}do NOT apply/);
      });
    });

    // THE LOOKUP MUST NOT LOSE THE SIGNAL, NOR DOUBLE IT. Any flag gh answers from search
    // (`--label`, `--search`, `--milestone`, `--type`, and their short forms) puts the lookup on an
    // index minutes behind a just-created issue; `--author` alone stays on the list API, which
    // takes the bot as `github-actions[bot]` (`--app` matches nothing there), measured with
    // `GH_DEBUG=api`. Under `bash -e` one failed lookup aborts before either branch.
    it('dedupes through the list API, by author and marker, and survives the lookup failing', () => {
      const lines = (step?.run ?? '').split(/\r?\n/);
      // COMMENT LINES DROPPED, or the sentence naming the flags it must not carry reads as a use.
      const commands = lines.filter((line) => !/^\s*#/.test(line)).join('\n');
      expect(commands.match(/gh issue list/g)).toHaveLength(1);
      expect(commands).not.toMatch(/--search|gh search/);

      // The lookup is the lines from `existing=$(` through the first one that does not continue,
      // so a later line cannot stand in for what the lookup itself lacks.
      const first = lines.findIndex((line) => line.includes('existing=$('));
      expect(first).toBeGreaterThanOrEqual(0);
      let last = first;
      while (last < lines.length - 1 && lines[last]!.trimEnd().endsWith('\\')) last += 1;
      const lookup = lines
        .slice(first, last + 1)
        .map((line) => line.trim().replace(/\\$/, ''))
        .join(' ');

      const listApi = ['--repo', '--state', '--author', '--limit', '--json', '--jq'];
      const flags = [...lookup.matchAll(/(?<=\s)-{1,2}[A-Za-z][\w-]*/g)].map((m) => m[0]);
      for (const flag of flags) expect([flag, listApi.includes(flag)]).toEqual([flag, true]);
      expect(lookup).toContain("--author 'github-actions[bot]'");
      expect(lookup).toContain('select(.body | contains(\\"$marker\\"))');
      expect(lookup).toMatch(/\|\| true\)$/);
    });
  });

  it('checks nothing out, which the self-repository reference is what allows', () => {
    for (const step of migrate.steps ?? []) {
      expect([step.uses, step.uses?.includes('actions/checkout') ?? false]).toEqual([
        step.uses,
        false,
      ]);
    }
    expect(selfCalls(migrate).length).toBeGreaterThan(0);
    for (const call of selfCalls(migrate)) expect(call.uses?.startsWith(SELF)).toBe(true);
  });
});

describe('the invoke is written once, and both workflows call it', () => {
  // EVERY FILE, NOT A LIST OF EXTENSIONS. `infra/docs/role-deploy.md` says the invoke is written
  // once, in the shared action, and an extension list would let a `.py` helper, an extensionless
  // script or a snippet in a `.md` carry one unseen, making that sentence false without anything
  // here going red. Directories are dropped; `.github` holds no binary.
  const files = readdirSync(join(REPO, '.github'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map(
      (entry) => `${entry.parentPath.replaceAll('\\', '/').slice(REPO.length + 1)}/${entry.name}`,
    );

  it('every self-repository reference resolves to a file that is here', () => {
    const referenced = Object.values(workflow('deploy-backend.yml').jobs)
      .concat(Object.values(workflow('migrate.yml').jobs))
      .flatMap((job) => job.steps ?? [])
      .filter((step) => step.uses?.startsWith(SELF))
      .map((step) => `${step.uses?.slice(SELF.length)}/action.yml`);
    expect(referenced.length).toBeGreaterThan(0);
    for (const file of new Set(referenced)) {
      expect([file, existsSync(join(REPO, file))]).toEqual([file, true]);
    }
  });

  it('is the only file under .github that invokes the runner', () => {
    expect(files).toContain(ACTION_FILE);
    const inlining = files.filter((file) => actionText(file).includes('aws lambda invoke'));
    expect(inlining).toEqual([ACTION_FILE]);
  });

  // THE INVOKE PRINTS ITS `env:` BLOCK, ADDRESS INCLUDED, so every job handing it one masks it in
  // a first step that reads the event: a mask read through `env:` prints the value itself.
  describe('is handed an address only by a job whose first step masks it', () => {
    const passing = readdirSync(join(REPO, '.github/workflows'))
      .filter((file) => /\.ya?ml$/.test(file))
      .flatMap((file) => {
        const wf = workflow(file);
        return Object.entries(wf.jobs).flatMap(([name, job]) =>
          selfCalls(job)
            .filter((call) => call.with?.email !== undefined)
            .map((call) => ({
              where: `${file} ${name}`,
              wf,
              job,
              call: `jobs.${name}.steps.${job.steps?.indexOf(call)}.with.email`,
              // The dispatch input the mask must read, taken from what the call hands over.
              key: /^\$\{\{ inputs\.(\w+) \}\}$/.exec(call.with?.email ?? '')?.[1],
            })),
        );
      });

    /** Every string in a parsed document, with the path it sits at. */
    const leaves = (value: unknown, path = ''): [string, string][] =>
      typeof value === 'string'
        ? [[path, value]]
        : value !== null && typeof value === 'object'
          ? Object.entries(value).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k))
          : [];

    it('finds the dispatch among them', () => {
      expect(passing.map(({ where }) => where)).toContain('migrate.yml migrate');
    });

    // AN ALLOW-LIST, NOT A LIST OF PLACES: a run name, a job name, a group or an `env:` at any level
    // is printed where no mask reaches, so an expression that can yield the address sits in the call.
    // `github` is refused whole but for a named property other than `event`: `toJSON(github)` and
    // `github['event']` carry the dispatch inputs as surely as `github.event` does. CASE-BLIND, as
    // the runner looks context keys up; and an expression runs to its first `}}`, so a `format`
    // string's own braces cannot hide it.
    it.each(passing)('$where: names the address in the call alone', ({ where, wf, call, key }) => {
      expect(key, where).toBeDefined();
      const reaches = new RegExp(
        `\\binputs\\.${key}\\b|\\binputs\\b(?!\\.\\w)|\\bgithub\\b(?!\\.(?!event\\b)\\w)`,
        'i',
      );
      const found = leaves(wf)
        .filter(([, text]) =>
          [...text.matchAll(/\$\{\{([\s\S]*?)\}\}/g)].some(([, e]) => reaches.test(e)),
        )
        .map(([at]) => at);
      expect(found, where).toEqual([call]);
    });

    // A skipped or tolerated mask step masks nothing, and one under `sh` fails on bash expansions.
    it.each(passing)('$where: nothing skips the mask or runs it outside bash', (caller) => {
      const { where, wf, job } = caller;
      const first = job.steps?.[0];
      expect(first?.if, where).toBeUndefined();
      expect(first?.['continue-on-error'], where).toBeUndefined();
      for (const shell of [first?.shell, job.defaults?.run?.shell, wf.defaults?.run?.shell])
        expect(shell ?? 'bash', where).toBe('bash');
    });

    // RUN, NOT READ: the runner unescapes `%25`, `%0D` and `%0A` in a command and a raw line break
    // ends one, so each line out must be a mask of one form of the value, escaped exactly.
    it.each(passing)('$where: the first step masks the address, raw and lower-cased', (caller) => {
      const { where, job, key = 'email' } = caller;
      const dir = mkdtempSync(join(tmpdir(), 'mask-'));
      // jq.exe writes an LF as CRLF unless `--binary` (jq's manual); the runner's Linux jq does not.
      const linuxJq = process.platform === 'win32' ? 'jq() { command jq --binary "$@"; }\n' : '';
      const masks = (inputs: Record<string, string>) => {
        const event = join(dir, 'event.json');
        writeFileSync(event, JSON.stringify({ inputs }));
        return execFileSync(
          BASH,
          ['--noprofile', '--norc', '-e', '-c', linuxJq + (job.steps?.[0]?.run ?? '')],
          {
            env: { ...process.env, GITHUB_EVENT_PATH: event },
            encoding: 'utf8',
          },
        );
      };
      try {
        expect(masks({ [key]: 'Owner%0A@Quirenote.COM' }), where).toBe(
          '::add-mask::Owner%250A@Quirenote.COM\n::add-mask::owner%250a@quirenote.com\n',
        );
        expect(masks({ [key]: 'Owner@X.com\r\nNext' }), where).toBe(
          '::add-mask::Owner@X.com%0D%0ANext\n::add-mask::owner@x.com%0D%0Anext\n',
        );
        // Each break ALONE too: one substitution of the pair passes the case above and leaves these raw.
        expect(masks({ [key]: 'Owner@X.com\nNext' }), where).toBe(
          '::add-mask::Owner@X.com%0ANext\n::add-mask::owner@x.com%0Anext\n',
        );
        expect(masks({ [key]: 'Owner@X.com\rNext' }), where).toBe(
          '::add-mask::Owner@X.com%0DNext\n::add-mask::owner@x.com%0Dnext\n',
        );
        expect(masks({ [key]: '' }), where).toBe('');
        expect(masks({}), where).toBe('');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  });

  it('is called by the dispatch as well, passing every input it takes', () => {
    const calls = selfCalls(workflow('migrate.yml').jobs.migrate);
    expect(calls).toHaveLength(1);
    expect(calls[0].with).toEqual({
      target: '${{ inputs.target }}',
      mode: '${{ inputs.mode }}',
      email: '${{ inputs.email }}',
    });
  });

  // THE TWO SETTINGS THAT COULD START A SECOND MIGRATION, asserted on the file rather than on a
  // step, because either one deleted from anywhere in it is the same failure: the CLI's clock
  // starts before the function's 900s ceiling and `ReadTimeoutError` is in botocore's retryable
  // set, so a trip would RE-INVOKE into a migration in flight.
  it('holds the no-timeout and no-retry settings, and both verdicts', () => {
    const text = actionText(ACTION_FILE);
    // ONE ATTEMPT FOR EVERY MODE THAT WRITES. `dry-run` is exempt on purpose — it mutates
    // nothing and runs seconds after `sam deploy` replaced the function — so the `else` arm is
    // what has to be pinned, not the literal: it is the one that binds `apply` and `rehearse`.
    expect(text).toContain('else attempts=1');
    expect(text).toContain('AWS_MAX_ATTEMPTS=$attempts');
    expect(text).toMatch(/if \[ "\$MIGRATE_MODE" = 'dry-run' \]; then attempts=/);
    expect(text).toContain('--cli-read-timeout 0');
    // A REPORT THAT IS ABSENT IS NOT A REPORT THAT PARSED: `jq empty` exits 0 on a zero-byte
    // file, so without the size test every verdict below it clears on an empty report.
    expect(text).toContain('[ -s "$report" ]');
    // Fixed filenames, and one job calls this up to three times — a stale report from the
    // previous mode would be uploaded as this one's evidence.
    expect(text).toContain('rm -f out.json invoke.json');
    const steps = action(ACTION_FILE).runs.steps ?? [];
    const invoke = steps.find((s) => s.run?.includes('aws lambda invoke'));
    expect(invoke?.run).toMatch(/if jq -e 'has\("FunctionError"\)' invoke\.json/);
    expect(invoke?.run).toMatch(/if jq -e '\.teardown\.dropped == false' out\.json/);
    // A raised handler and a refused statement arrive the same way — the handler throws and Lambda
    // answers 200 with `FunctionError` — so what has to be pinned is that each check EXITS.
    expect(invoke?.run).toMatch(/the migration handler raised[^\r\n]*[\r\n]\s*exit 1/);
    expect(invoke?.run).toMatch(/drop it by hand[^\r\n]*[\r\n]\s*exit 1/);
  });

  it('keeps the report whatever the outcome, under a name no second call can collide with', () => {
    const steps = action(ACTION_FILE).runs.steps ?? [];
    const keep = steps.find((s) => s.uses?.startsWith('actions/upload-artifact'));
    expect(keep?.if).toBe('always()');
    // THE MODE AND THE ATTEMPT BOTH, because one run calls this action up to three times and
    // `upload-artifact` refuses a name it has already uploaded. `run_attempt` is the one a
    // reader would prune as noise: `run_id` does not change on "Re-run failed jobs", so without
    // it an `if: always()` upload reddens a re-run whose apply had just succeeded.
    expect(keep?.with?.name).toContain('${{ inputs.mode }}');
    expect(keep?.with?.name).toContain('${{ inputs.target }}');
    expect(keep?.with?.name).toContain('${{ github.run_attempt }}');
  });

  it('counts what is pending before it can fail on the teardown', () => {
    const steps = action(ACTION_FILE).runs.steps ?? [];
    const invoke = steps.find((s) => s.run?.includes('aws lambda invoke'));
    const counted = invoke?.run?.indexOf('pending=') ?? -1;
    const teardown = invoke?.run?.indexOf('.teardown.dropped == false') ?? -1;
    expect(counted).toBeGreaterThanOrEqual(0);
    // A rehearsal that applied cleanly and could not drop its schema still planned correctly, and
    // the count is what the next job is gated on: written after the exit, it would never be set.
    expect(counted).toBeLessThan(teardown);
  });
});

// THE TOKEN IS MINTED FROM THE RUNNER'S ENVIRONMENT: GitHub hands every step of a job holding
// `id-token: write` the request URL and the request token, so dependency code running in that job
// — the suite, a lint plugin, the bundler, a smoke test's `require` — can assume the deploy role.
// pnpm refuses install-time scripts and nothing else. So the token sits on the jobs that assume a
// role, and those run no dependency code: what they deploy is built one job earlier and handed
// over as an artifact kept one day. [*Deployment*]
describe('the OIDC token is granted to jobs that run no dependency code', () => {
  const files = readdirSync(join(REPO, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f));
  const jobs = files.flatMap((file) =>
    Object.entries(workflow(file).jobs).map(([name, job]) => ({
      where: `${file} ${name}`,
      file,
      job,
    })),
  );
  const minting = jobs.filter(({ job }) => job.permissions?.['id-token'] === 'write');
  const deploying = jobs.filter(({ job }) =>
    resolvedSteps(job).some((s) => /\bsam deploy\b|deploy-amplify\.sh/.test(s.run ?? '')),
  );

  // Anchors: the assertions below are about absence, and an absence over an empty set passes.
  it('finds the jobs that assume a role, and the two that deploy', () => {
    expect(minting.map(({ where }) => where).sort()).toEqual([
      'deploy-backend.yml deploy',
      'deploy-backend.yml migrate',
      'deploy-frontend.yml deploy',
      'migrate.yml migrate',
    ]);
    expect(deploying.map(({ where }) => where).sort()).toEqual([
      'deploy-backend.yml deploy',
      'deploy-frontend.yml deploy',
    ]);
  });

  // Read-only at the top level, write where a job needs it, which is Scorecard's Token-Permissions
  // rule. PRESENT, not merely free of `write`: left out, the token takes the repository's default.
  it.each(files)('%s grants nothing but reads at the top level', (file) => {
    const top = workflow(file).permissions;
    expect(top).toBeDefined();
    expect(Object.values(top ?? {}).filter((v) => v !== 'read' && v !== 'none')).toEqual([]);
  });

  // The runtimes by name, in the job's own steps and in the `$/` actions it calls — a `node -e`
  // moved into the composite action is the same token in the same job. Comment lines dropped, or
  // a sentence naming the rule would read as a use.
  it.each(minting)('$where runs no package manager and no node', ({ job }) => {
    const steps = resolvedSteps(job);
    expect(steps.filter((s) => s.uses?.startsWith('actions/setup-node'))).toEqual([]);
    const commands = steps
      .flatMap((s) => (s.run ?? '').split(/\r?\n/))
      .filter((line) => !/^\s*#/.test(line));
    expect(commands.filter((line) => /\b(pnpm|npx|npm|yarn|node|corepack)\b/.test(line))).toEqual(
      [],
    );
  });

  // The repository is public, so the bundle is readable by anyone while it is kept, and a day is
  // enough to hand it between two jobs of one run.
  it.each(deploying)(
    '$where deploys what a job without the token built, kept one day',
    ({ file, job }) => {
      const needs = [job.needs ?? []].flat();
      const builders = needs
        .map((name) => workflow(file).jobs[name])
        .filter((b) => b !== undefined && b.permissions?.['id-token'] !== 'write');
      const uploads = builders.flatMap((b) =>
        resolvedSteps(b).filter((s) => s.uses?.startsWith('actions/upload-artifact')),
      );
      expect(uploads).toHaveLength(1);
      expect(uploads[0].with?.['retention-days']).toBe(1);
      const downloads = resolvedSteps(job).filter((s) =>
        s.uses?.startsWith('actions/download-artifact'),
      );
      expect(downloads.map((s) => s.with?.name)).toEqual([uploads[0].with?.name]);
    },
  );

  // Two paths upload from their common ancestor, so the backend's lands back under `infra/`,
  // where every `CodeUri: dist/` and the description check read it.
  it('restores the backend bundle where the templates and the check read it', () => {
    const wf = workflow('deploy-backend.yml');
    const upload = resolvedSteps(wf.jobs.build).find((s) =>
      s.uses?.startsWith('actions/upload-artifact'),
    );
    const download = resolvedSteps(wf.jobs.deploy).find((s) =>
      s.uses?.startsWith('actions/download-artifact'),
    );
    expect(upload?.with?.path?.split(/\r?\n/).filter(Boolean)).toEqual([
      'infra/dist',
      'infra/shipped',
    ]);
    expect(download?.with?.path).toBe('infra');
  });

  // The build job holds the branch's whole-run group too.
  it('bounds the backend build well under the 360-minute default', () => {
    const minutes = workflow('deploy-backend.yml').jobs.build['timeout-minutes'] ?? 0;
    expect(minutes > 30 && minutes < 360).toBe(true);
  });
});

// THE DEV API'S TEST BYPASS IS DEV'S ALONE (*Auth model*, ASVS 5.0 13.4.2): production's stack
// names no variable for it and grants no read of it, and a `main` deploy writes no parameter.
describe('the bot-check bypass exists in dev alone', () => {
  const POLICY = 'BotCheckBypassPolicy';
  const PARAMETER = '/quirenote/dev/bot-check-bypass';
  const ARN = 'arn:${AWS::Partition}:ssm:${AWS::Region}:${AWS::AccountId}:parameter' + PARAMETER;
  const variablesOf = (r: Resource) =>
    ((r.Properties?.Environment as { Variables?: Record<string, unknown> } | undefined)
      ?.Variables ?? {}) as Record<string, unknown>;

  it('names its parameter to the relay in dev, and nothing in production', () => {
    const at = [...envVars('AuthRelayFunction'), 'BOT_CHECK_BYPASS_PARAMETER'];
    expect(variablesOf(user.Resources.AuthRelayFunction).BOT_CHECK_BYPASS_PARAMETER).toEqual([
      'IsProd',
      'AWS::NoValue',
      PARAMETER,
    ]);
    expect(intrinsicAt(userDoc, ...at, 1)).toEqual({ tag: '!Ref', value: 'AWS::NoValue' });
    expect(intrinsicAt(userDoc, ...at, 2)).toEqual({ tag: undefined, value: PARAMETER });
  });

  // `/applications` keeps the real check on every host, so the relay is the only reader.
  it('is named to no other function', () => {
    const naming = [...resources(archive), ...resources(user)]
      .filter(
        ([, r]) =>
          Object.keys(variablesOf(r)).some((name) => name.includes('BYPASS')) ||
          JSON.stringify(r.Properties?.Policies ?? []).includes('bot-check-bypass'),
      )
      .map(([id]) => id);
    expect(naming).toEqual(['AuthRelayFunction']);
    expect(JSON.stringify(user.Resources.AuthRelayFunction.Properties?.Policies)).not.toContain(
      'bot-check-bypass',
    );
  });

  it('is read under a grant of its own, to the relay’s role, rendered in dev alone', () => {
    const policy = user.Resources[POLICY];
    expect(policy?.Type).toBe('AWS::IAM::Policy');
    expect(policy?.Condition).toBe('IsDev');
    expect(user.Conditions?.IsDev).toEqual([{ Condition: 'IsProd' }]);
    expect(policy?.Properties?.Roles).toHaveLength(1);
    expect(intrinsicAt(userDoc, 'Resources', POLICY, 'Properties', 'Roles', 0)).toEqual({
      tag: '!Ref',
      value: 'AuthRelayFunctionRole',
    });
    const document = (policy?.Properties as { PolicyDocument?: { Statement: unknown[] } })
      ?.PolicyDocument;
    expect(document?.Statement).toEqual([
      { Effect: 'Allow', Action: 'ssm:GetParameter', Resource: ARN },
    ]);
    const resourceAt = ['Resources', POLICY, 'Properties', 'PolicyDocument', 'Statement', 0];
    expect(intrinsicAt(userDoc, ...resourceAt, 'Resource').tag).toBe('!Sub');
    const ids = (env: Env) => resourcesIn(env).map(({ id }) => id);
    expect(ids('dev')).toContain(POLICY);
    expect(ids('prod')).not.toContain(POLICY);
  });

  it('is in the dev boundary, and production’s names none', () => {
    expect(readFileSync(boundaryFile('dev'), 'utf8')).toContain(
      'arn:aws:ssm:eu-north-1:*:parameter/quirenote/dev/bot-check-bypass',
    );
    expect(readFileSync(boundaryFile('prod'), 'utf8')).not.toContain('bot-check-bypass');
  });

  it('is composed by the relay alone', () => {
    const read = (file: string) =>
      stripTs(readFileSync(join(REPO, 'infra/src', file), 'utf8'), file);
    expect(read('auth-relay.ts')).toContain('withBypass(');
    expect(read('applications.ts')).not.toMatch(/withBypass|bypassFromEnvironment|BYPASS_HEADER/);
  });

  describe('is written by the dev deploy alone', () => {
    const steps = workflow('deploy-backend.yml').jobs.deploy.steps ?? [];
    const writing = steps.filter((s) => s.run?.includes('bot-check-bypass'));
    const [write] = writing;

    it('in one step, off `main`, from the environment’s secret', () => {
      expect(writing).toHaveLength(1);
      expect(write?.if).toBe("github.ref_name != 'main'");
      expect(write?.env?.BOT_CHECK_BYPASS).toBe('${{ secrets.BOT_CHECK_BYPASS }}');
      expect(write?.['continue-on-error']).toBeUndefined();
      // Before the user stack deploys, as the Turnstile secret is: the relay reads it on first use.
      const userStack = steps.findIndex((s) => s.run?.includes('template-user.yaml'));
      expect(steps.indexOf(write as Step)).toBeLessThan(userStack);
    });

    /** The step under `bash -e`, `aws` recording its arguments and the request file it was given. */
    const run = (value: string) => {
      const script = write?.run;
      if (script === undefined) throw new Error('no step writes the bot-check bypass');
      const dir = mkdtempSync(join(tmpdir(), 'bypass-step-'));
      const posix = (p: string) => p.replaceAll('\\', '/');
      const args = join(dir, 'args.txt');
      const request = join(dir, 'request.json');
      const stub =
        'aws() { printf \'%s\\n\' "$@" > "$ARGS"; for a in "$@"; do case "$a" in ' +
        'file://*) cp "${a#file://}" "$REQUEST";; esac; done; }\n';
      try {
        let status = 0;
        try {
          execFileSync(BASH, ['--noprofile', '--norc', '-e', '-c', stub + script], {
            env: {
              ...process.env,
              BOT_CHECK_BYPASS: value,
              AWS_REGION: 'eu-north-1',
              RUNNER_TEMP: posix(dir),
              ARGS: posix(args),
              REQUEST: posix(request),
            },
            encoding: 'utf8',
            stdio: 'pipe',
          });
        } catch (err) {
          const code = (err as { status?: unknown }).status;
          if (typeof code !== 'number') throw err;
          status = code;
        }
        return {
          status,
          args: existsSync(args) ? readFileSync(args, 'utf8') : undefined,
          request: existsSync(request)
            ? (JSON.parse(readFileSync(request, 'utf8')) as unknown)
            : undefined,
        };
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    };

    // AN UNSET SECRET FAILS THE DEPLOY, as the Turnstile secret's does: a skipped write would leave
    // a revoked value live, since rotation is how the bypass is revoked.
    // ON THE VALUE AS WRITTEN: the relay trims what it reads, so whitespace would pass here and fail there.
    it('fails, and writes nothing, when the secret is unset, short or holds whitespace', () => {
      const long = 'x'.repeat(32);
      for (const weak of [
        '',
        'test',
        'x'.repeat(31),
        `${'x'.repeat(31)}
`,
        ' '.repeat(32),
        `${long} `,
        `x ${long}`,
      ]) {
        const { status, args } = run(weak);
        expect([weak, status === 0, args]).toEqual([weak, false, undefined]);
      }
    });

    it('writes the SecureString from a file, never from the command line', () => {
      const VALUE = 'the-dev-bypass-value-of-forty-characters';
      const { status, args, request } = run(VALUE);
      expect(status).toBe(0);
      expect(args).toContain('put-parameter');
      expect(args).not.toContain(VALUE);
      expect(request).toEqual({
        Name: PARAMETER,
        Type: 'SecureString',
        Value: VALUE,
        Overwrite: true,
      });
    });
  });
});
