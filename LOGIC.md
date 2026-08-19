# How the model works

Plain-English description of the deterministic logic. Every number here is read
from [`src/config.js`](src/config.js), which is the only place any of them are
defined.

---

# Part 1 — The health score

A 0–100 score built from five weighted components. **No LLM is involved at any
point in producing this number.** The scoring engine is pure arithmetic over
account fields; the AI layer runs afterwards, receives the finished score, and
writes prose about it. If the API is unreachable, every score and every ranking
is unchanged.

Wrapbook bills a percentage of payroll processed. That single fact drives every
choice below — a customer who renews but moves half their shows to another
vendor is a 50% revenue loss that a logo-based health model would score as a
win. So the model measures payroll, not engagement.

## Activity cadence — 25 points

Ratio of `daysSinceLastPayrollRun` to `historicalCadenceDays`, the median gap
between this account's own projects.

| Ratio | Points |
|---|---|
| ≤ 1.0 | 25 |
| ≤ 1.5 | 18 |
| ≤ 2.0 | 9 |
| > 2.0 | 0 |

**Override:** if a next project is scheduled, this component cannot score below
**17** regardless of the ratio.

*Why:* revenue only arrives when payroll runs, but production is bursty. A
70-day silence is routine for a company that shoots quarterly and alarming for
one that shoots weekly. Measuring each account against its *own* rhythm rather
than a fixed threshold is what separates "between shows" from "leaving," and it
is the single most important idea in the model.

## Volume trend — 25 points

Percentage change in trailing 90-day payroll against the prior 90 days.

| Change | Points |
|---|---|
| ≥ 0% | 25 |
| ≥ −20% | 19 |
| ≥ −40% | 10 |
| < −40% | 0 |

*Why:* this is the component that catches the failure mode a logo-retention
model cannot see. An account can run payroll on schedule, never complain, renew
on time, and still be halving its revenue contribution. Volume trend is the
earliest place that shows up.

Two special cases: an account that has **never run payroll** has no baseline and
is credited at **60%** of the component rather than zero or full — see
Onboarding below. An account that has run payroll before but has **nothing in
either 90-day window** scores **0**; that is dormancy, not absence of data.

## Pipeline — 15 points

**15** if there is at least one active project or a scheduled next project.
**0** if neither.

*Why:* cadence and volume are both backward-looking. A booked project is the
only forward-looking signal in the data, and it is the entire difference between
a quiet account with work coming and a quiet account with nothing behind it.

## Support health — 20 points

Starts at **20** and deducts:

- **Per open case by severity:** critical −8, high −4, medium −1.5, low −0.5
- **−6** once, if two or more open cases share a *systemic* theme
- **−2** per open case older than **14 days**

Floors at 0.

*Why:* payroll errors are existential for a production — crew paid incorrectly
is a union problem, not a support ticket. But raw case count measures how chatty
an account is, not how much trouble it is in.

### Noise themes vs. systemic themes

This is the distinction that makes the component work. Cases carry a theme
(`union_fringe_calc`, `tax_compliance`, `startwork_onboarding`, `payment_timing`,
`ap_invoicing`, `access_permissions`, `integrations`, `billing_dispute`).

Six access-permission tickets means someone joined the crew and someone left. It
is administrative churn and it concentrates naturally on busy, healthy accounts.
Two fringe-calculation disputes means the union math is wrong, which is the kind
of thing that loses the account.

So concentration only counts on themes where concentration means something.
`access_permissions` is currently the only theme on the noise list. Cases with a
noise theme still cost their severity points and still age — they just cannot
trigger the −6 systemic penalty, and they cannot fire the theme-escalation play.

Without this rule, the loudest healthy account in the book would be penalised
harder than the account with a genuine systemic problem, which is exactly the
behaviour the product exists to prevent.

## Onboarding — 15 points

Applies only before an account reaches steady state. Compares days in the
current stage against a benchmark: kickoff **5**, setup **10**, first_project
**7**, first_payroll **14**.

| Condition | Points |
|---|---|
| At or under benchmark | 15 |
| Up to 2× benchmark | 8 |
| Over 2× benchmark, **or any checklist item blocked** | 0 |

*Why:* an account that has not reached first payroll produces no revenue at all,
whatever the contract says. Before there is payroll history, time-in-stage is
the only health signal that exists.

**In steady state** this component does not apply, and its 15 points are
redistributed proportionally across the other four so the total stays on the
same 0–100 scale the bands assume. In practice that scales each remaining
component by 100/85.

## Bands

| Score | Band |
|---|---|
| 80–100 | Healthy |
| 60–79 | Watch |
| 40–59 | At Risk |
| below 40 | Critical |

---

# Part 2 — Prioritization

Health score alone is the wrong sort order. A small account in freefall should
not displace a large one sliding quietly.

```
priority = (risk + urgencyBonus) × value
```

**risk** = 100 − health score. Converts "how healthy" into "how much attention
is warranted." Range 0–100.

**urgencyBonus** = **+15** if the MSA renews within **45 days**, otherwise 0.
Added to risk *before* the multiply.

**value** = annual payroll volume, log-scaled and clamped to a **0.5–2.0**
multiplier between anchors of **$100K** and **$25M**. Log-scaled because payroll
volumes in the book span two orders of magnitude; on a linear scale the largest
account would swamp everything else. Fixed anchors rather than the book's own
min and max, so one account's numbers don't shift when another account changes.

Accounts snoozed to a future date are excluded from the queue entirely.

## Two decisions, and what each cost

### Dropping actionability and recency

The formula originally carried five terms. Actionability weighted an account by
whether there was a move available (1.0 if actionable, 0.5 if waiting on the
customer, 0.2 if no play applied); recency halved accounts contacted in the last
seven days.

Both were removed for simplicity. **What that traded away:** the queue no longer
distinguishes an unhealthy account you can save today from one you can do
nothing about, and no longer suppresses an account you already called yesterday.

The visible consequence is that an account whose selected play is explicitly
"no action needed" can now rank above an account with a real play to run —
because ranking is driven purely by residual risk and size, with no term for
whether anything is actionable. The list view greys those rows out, but the sort
order does not reflect it.

### Making urgency additive rather than multiplicative

Urgency was originally a ×1.5 multiplier. That doesn't work, because
`risk = 100 − score` has almost no range at the top: a healthy account scoring
98 has a risk of 2, and 2 × 1.5 is still smaller than an untouched risk of 8. A
renewal cliff on an otherwise-healthy account sorted below accounts the engine
had already said to ignore. Adding a flat 15 before the multiply fixes it
without needing an artificial floor on risk.

**What that traded away:** the bonus is a flat quantity, not proportional. On a
Critical account with a risk of 76, an imminent renewal adds 20% — barely
visible. On a Healthy account with a risk of 2, it adds 750% and dominates. That
is the intended behaviour (a renewal is *news* on a healthy account and noise on
a dying one), but it does mean renewal urgency has very uneven weight across the
book, and a renewal on a large at-risk account gets less lift than intuition
suggests.

## Tiering

Separately from ranking, accounts are tiered by annual payroll volume — top
**10%** Tier 1, next **30%** Tier 2, remaining **60%** Tier 3. Tier decides
automation routing, not queue position: Tier 1 plays are always CSM-executed,
Tier 3 plays run automated by default.
