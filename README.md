# Wrapbook — CSM Account Health

A working mock of a Customer Success account health view for Wrapbook, which
provides payroll and accounting to film and commercial production companies.

Revenue is a percentage of payroll processed, not seats or subscriptions, and
customers work in project cycles — a show, a season, a commercial — so activity
is naturally bursty. The design goal is to let one CSM cover ~500 accounts
instead of ~50, which means the app's real job is deciding which accounts
**don't** need attention this week. Generic SaaS health signals (login
frequency, seat utilisation, DAU, feature adoption, NPS) do not exist in this
business and appear nowhere in the model.

## Running it

Requires Node 18+.

```bash
npm install
npm run dev
```

Then open the URL Vite prints (http://localhost:5173 by default).

```bash
npm run verify
```

Runs all ten accounts through the scoring engine, prints expected band vs actual
band, prints the partitioned queue, and asserts the requirements each account
exists to prove. Exits non-zero on any mismatch. Run it after changing anything
in `src/config.js`.

### AI narratives

`src/narratives.json` is committed, so the app demos with no API key. To refresh
it:

```bash
ANTHROPIC_API_KEY=sk-... npm run narratives
```

The model is set in one place — `NARRATIVE_MODEL` at the top of
`src/narrative.js`, currently `claude-sonnet-5`. Pass account ids to regenerate
a subset: `npm run narratives acc_halyard acc_meridian`.

A **Regenerate** button appears on the detail view only when
`VITE_ANTHROPIC_API_KEY` is set in the environment or a `.env` file; it is
hidden otherwise. `npm run verify` fails if a cached narrative points at a
different play than the rules engine now selects, so a config change cannot
leave the cache silently stale.

Note: the committed `src/narratives.json` was authored offline against the same
prompt and schema the generator uses, because no API credentials were available
in the build environment. Running `npm run narratives` replaces it with live
output.

## The ten accounts

These are engineered test cases, not filler. Each exists to prove the model
catches — or correctly ignores — one specific pattern.

| # | Account | Scenario | Proves |
|---|---|---|---|
| 1 | Northlight Pictures | Steady episodic | Control case. Guards against false positives. |
| 2 | Redcliff Entertainment | Between shows | **Healthy.** 70 days since payroll against a 90-day cadence with the next block booked. A naive model flags this and burns CSM attention on a customer who is fine. |
| 3 | Sable & Vine Studios | Silent decliner | **At Risk.** Payroll ran 9 days ago so activity looks normal, but volume is down 60% with an empty slate. The hardest catch. |
| 4 | Halyard Films | Stalled onboarding | At Risk, with the blocked checklist item as the named driver. |
| 5 | Broadcast Row Media | Loud but healthy | Six low-severity access tickets must **not** top the queue. Count vs theme. |
| 6 | Meridian Television Group | Systemic support risk | Three cases on one theme must **outrank #5** despite half the case count. |
| 7 | Ninth Street Commercial | Renewal cliff | Healthy on every signal, renews in 28 days. Must outrank the no-action accounts on urgency alone. |
| 8 | Palo Verde Content Co. | Fast-start new account | Healthy, surfaced as an expansion play rather than a rescue. |
| 9 | Tidewater Motion Picture Co. | Ghost | **Critical.** No payroll in 210 days against a 60-day cadence. Silence is not health. |
| 10 | Crosstown Studios Group | High value, moderate risk | Must outrank a smaller account in worse shape. Tests the value multiplier. |

`historicalCadenceDays` — the median gap between an account's own projects — is
the most important field in the model. It is what lets the app tell "between
shows" apart from "leaving." Account 2 and account 9 are the same shape of
signal at different ratios: 0.78× is normal, 3.5× is dead.

## What the queue does

The list is partitioned, not just sorted. Accounts a CSM should work are ranked
on top; accounts whose selected play is explicitly "nothing is required here"
(`P6_SUPPORT_ROUTE`, `P10_NONE`) collapse into a separate section beneath;
snoozed accounts are excluded entirely and sit behind a toggle.

That partition is the product. Finding accounts in trouble is the easy half —
confidently deciding that the rest are fine is what lets one CSM cover 500
instead of 50, and a ranked list alone cannot say it. The header counts dollars
rather than logos for the same reason: Wrapbook bills a percentage of payroll,
so a customer who renews but moves half their shows elsewhere is a 50% loss that
account-count metrics score as a win.

## Architecture

Every tunable value — component weights, band cut-offs, severity mappings,
stage benchmarks, case-theme taxonomy, the play library with its trigger
predicates and evaluation order, tier cut-offs, promotion triggers, and the AI
prompt — lives in `src/config.js` and nowhere else; the engines contain no
literals of their own, so a CS lead can retune the model without a release.
`src/data.js` holds the fixture as day-offsets resolved against today, so it
never rots. `src/scoring.js` is pure functions: in an account bundle, out a
0–100 score, a band, and a per-component breakdown carrying points earned,
points available and the raw signal behind each — a score a CSM cannot
interrogate is a score they won't trust. Components that don't apply (onboarding
in steady state) are dropped and their weight redistributed proportionally, so
the total always sits on the scale the band cut-offs assume. `src/plays.js`
walks the configured evaluation order and returns the first matching play id;
`src/priority.js` ranks the book by `(risk + urgencyBonus) × value` and excludes
snoozed accounts. The LLM sits strictly downstream of all of it: it receives the
computed score, the signals behind it, and the play id the rules engine already
chose, and converts them into a situation read and a drafted message. It
calculates nothing and it does not choose the play. React and Tailwind render
two views — a partitioned priority queue and an account detail — and hold snooze
in component state, applied to the fixture before scoring so snoozing genuinely
removes an account from the queue rather than hiding a row.

## Deploying

Static Vite build, no backend, no runtime environment variables. Vercel
auto-detects the framework; the defaults are correct (build `npm run build`,
output `dist`).

**Do not set `VITE_ANTHROPIC_API_KEY` in a deployment.** Anything prefixed
`VITE_` is inlined into the public JavaScript bundle at build time. Without it
the live-API branch is tree-shaken out entirely — the deployed app reads only
the committed `src/narratives.json`. That variable is for local development.

## Other documents

| File | What it covers |
|---|---|
| [`LOGIC.md`](LOGIC.md) | The deterministic model in plain English — every component, weight and threshold, and why each signal indicates health in a business billed on payroll volume |
| [`CONFIG-VS-BUILD.md`](CONFIG-VS-BUILD.md) | What a CS lead can tune without a release, versus what needs a Systems Architect, and why the sequencing matters |
| [`ASSUMPTIONS.md`](ASSUMPTIONS.md) | Every decision made where the spec was thin, and what to confirm with a CS stakeholder before building for real |
