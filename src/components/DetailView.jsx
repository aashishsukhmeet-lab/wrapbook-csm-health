/**
 * One account, interrogable.
 *
 * Every component of the score shows points earned, points available, and the
 * raw signal behind it. A score a CSM cannot interrogate is a score they will
 * not trust — so the breakdown is the top of the page, not a footnote.
 */

import { useState } from 'react';
import { BandPill, SeverityPill, ChecklistRow, Bar, humanize } from './ui.jsx';
import { usd } from '../scoring.js';
import { plays as library } from '../config.js';
import { regenerateNarrative, NARRATIVE_MODEL } from '../narrative.js';

const API_KEY = import.meta.env.VITE_ANTHROPIC_API_KEY;

function Section({ title, aside, children }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {aside && <span className="text-xs text-slate-400">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function ScoreBreakdown({ score }) {
  return (
    <div className="space-y-3">
      {score.components.map((c) => (
        <div key={c.id} className={c.applicable ? '' : 'opacity-45'}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium text-slate-800">{c.label}</span>
            <span className="shrink-0 text-sm tabular-nums text-slate-600">
              {c.applicable ? (
                <>
                  {c.earned} <span className="text-slate-400">/ {c.available}</span>
                </>
              ) : (
                <span className="text-xs">not applicable</span>
              )}
            </span>
          </div>
          {c.applicable && (
            <div className="mt-1.5">
              <Bar earned={c.earned} available={c.available} />
            </div>
          )}
          <div className="mt-1.5 text-xs text-slate-600">{c.signal}</div>
          <div className="text-xs text-slate-400">{c.detail}</div>
          {c.redistributed && (
            <div className="mt-0.5 text-[11px] text-slate-400">
              Base weight {c.baseWeight}; scaled up because onboarding does not apply in steady state.
            </div>
          )}
        </div>
      ))}
      <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
        <span className="text-sm font-semibold text-slate-900">Total</span>
        <span className="text-sm font-semibold tabular-nums text-slate-900">{score.total.toFixed(1)} / 100</span>
      </div>
    </div>
  );
}

function PlayCard({ playId, matchedOn }) {
  const play = playId ? library[playId] : null;

  if (!play) {
    return (
      <div className="text-sm text-slate-600">
        No play fired. The account is below the P10 health gate and matched no other trigger — the rules engine has
        nothing to offer, which is itself worth knowing.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-white">{play.id}</span>
        <span className="text-xs text-slate-500">{play.route}</span>
        {play.channel && (
          <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">{play.channel}</span>
        )}
      </div>
      <p className="text-sm text-slate-800">{play.action}</p>
      <p className="text-xs text-slate-400">Triggered on: {matchedOn}</p>
    </div>
  );
}

function Narrative({ narrative, error, busy }) {
  if (busy) return <p className="text-sm text-slate-400">Generating…</p>;
  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!narrative) {
    return (
      <p className="text-sm text-slate-500">
        No cached narrative for this account. Run <code className="text-xs">npm run narratives</code> with an API key
        to generate one.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-800">{narrative.situation}</p>
      <div className="text-xs">
        <span className="uppercase tracking-wide text-slate-400">Primary driver</span>
        <div className="text-slate-700">{narrative.primaryDriver}</div>
      </div>
      {narrative.suggestedAction?.rationale && (
        <div className="text-xs">
          <span className="uppercase tracking-wide text-slate-400">
            Why this play{narrative.suggestedAction.channel ? ` · ${narrative.suggestedAction.channel}` : ''}
          </span>
          <div className="text-slate-700">{narrative.suggestedAction.rationale}</div>
        </div>
      )}
      {narrative.draftMessage && (
        <div>
          <span className="text-xs uppercase tracking-wide text-slate-400">Draft</span>
          <pre className="mt-1 whitespace-pre-wrap rounded border border-slate-200 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700">
            {narrative.draftMessage}
          </pre>
        </div>
      )}
    </div>
  );
}

export default function DetailView({ entry, narrative, onBack, onSnooze, onUnsnooze, snoozeDays }) {
  const { account, bundle, score, playId, matchedOn, priority, factors, tierLabel, tierHandling, daysToRenewal } = entry;
  const [live, setLive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const openCases = bundle.cases.filter((c) => c.status === 'open');
  const closedCases = bundle.cases.filter((c) => c.status !== 'open');

  async function handleRegenerate() {
    setBusy(true);
    setError(null);
    try {
      setLive(await regenerateNarrative(entry, API_KEY));
    } catch (e) {
      setError(String(e.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-sm text-sky-700 hover:underline">
        ← Back to queue
      </button>

      <header className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold text-slate-900">{account.name}</h2>
              <BandPill band={score.band} score={score.total} />
              {entry.snoozed && (
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600">
                  Snoozed until {account.snoozedUntil}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {humanize(account.segment)} · {tierLabel} · {usd(account.annualPayrollVolume)} trailing 12mo ·{' '}
              {account.csmOwner}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">{tierHandling}</p>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase tracking-wide text-slate-400">Priority</div>
            <div className="text-2xl font-semibold tabular-nums text-slate-900">{priority.toFixed(1)}</div>
            <div className="mt-0.5 text-[11px] tabular-nums text-slate-500">
              ({factors.risk.toFixed(1)} risk
              {factors.urgencyBonus > 0 && <span className="text-amber-700"> + {factors.urgencyBonus} renewal</span>}) ×{' '}
              {factors.value.toFixed(2)} value
            </div>
            <div className="mt-2">
              {entry.snoozed ? (
                <button
                  onClick={() => onUnsnooze(account.id)}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  Unsnooze
                </button>
              ) : (
                <button
                  onClick={() => onSnooze(account.id)}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  Snooze {snoozeDays} days
                </button>
              )}
            </div>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4">
          {[
            ['MSA renewal', `${account.msaRenewalDate} (${daysToRenewal}d)`],
            ['Last CSM touch', `${account.daysSinceLastCsmTouch}d ago`],
            ['Last payroll', account.daysSinceLastPayrollRun == null ? 'never' : `${account.daysSinceLastPayrollRun}d ago`],
            ['Historical cadence', account.historicalCadenceDays == null ? 'no history' : `${account.historicalCadenceDays}d`],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-slate-400">{k}</dt>
              <dd className="text-slate-700">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Score breakdown" aside={`${score.total.toFixed(1)} / 100 · ${score.band.label}`}>
          <ScoreBreakdown score={score} />
        </Section>

        <div className="space-y-4">
          <Section title="Recommended play">
            <PlayCard playId={playId} matchedOn={matchedOn} />
          </Section>

          <Section
            title="AI narrative"
            aside={
              API_KEY ? (
                <button
                  onClick={handleRegenerate}
                  disabled={busy}
                  className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {busy ? 'Regenerating…' : 'Regenerate'}
                </button>
              ) : (
                `cached · ${NARRATIVE_MODEL}`
              )
            }
          >
            <Narrative narrative={live ?? narrative} error={error} busy={busy} />
          </Section>

          <Section title="Onboarding" aside={`${humanize(account.onboardingStage)} · ${account.daysInCurrentStage}d in stage`}>
            <ul className="divide-y divide-slate-100">
              {bundle.checklist.map((i) => (
                <ChecklistRow key={i.id} item={i} />
              ))}
            </ul>
            {account.timeToFirstPayrollDays != null && (
              <p className="mt-2 text-xs text-slate-400">
                Time to first payroll: {account.timeToFirstPayrollDays} days
              </p>
            )}
          </Section>
        </div>
      </div>

      <Section title="Cases" aside={`${openCases.length} open · ${closedCases.length} closed`}>
        {bundle.cases.length === 0 ? (
          <p className="text-sm text-slate-500">No cases on record.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <tbody>
              {[...openCases, ...closedCases].map((c) => (
                <tr key={c.id} className={`border-b border-slate-100 ${c.status === 'open' ? '' : 'text-slate-400'}`}>
                  <td className="py-2 pr-3">{c.subject}</td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">{c.theme}</td>
                  <td className="py-2 pr-3">
                    <SeverityPill severity={c.severity} />
                  </td>
                  <td className="py-2 pr-3 text-xs tabular-nums">{c.ageDays}d</td>
                  <td className="py-2 text-right text-xs">{c.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      {bundle.projects.length > 0 && (
        <Section title="Projects" aside={`${account.activeProjectCount} active`}>
          <table className="w-full text-left text-sm">
            <tbody>
              {bundle.projects.map((p) => (
                <tr key={p.id} className={`border-b border-slate-100 ${p.status === 'wrapped' ? 'text-slate-400' : ''}`}>
                  <td className="py-2 pr-3">{p.name}</td>
                  <td className="py-2 pr-3 text-xs">{p.status}</td>
                  <td className="py-2 pr-3 text-xs tabular-nums">
                    {p.startDate} → {p.endDate ?? '—'}
                  </td>
                  <td className="py-2 pr-3 text-xs tabular-nums">{usd(p.payrollVolume)}</td>
                  <td className="py-2 text-right text-xs">{p.isUnion ? 'union' : 'non-union'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
    </div>
  );
}
