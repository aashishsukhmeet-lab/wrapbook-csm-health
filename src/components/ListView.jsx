/**
 * The priority queue.
 *
 * Sorted by priority, not by health score — the job of this view is to say
 * which accounts do NOT need attention this week, which is why the no-action
 * plays (P6, P10) and the snooze toggle matter as much as the ranking.
 */

import { BandPill, humanize } from './ui.jsx';
import { usd } from '../scoring.js';

const NO_ACTION_PLAYS = ['P6_SUPPORT_ROUTE', 'P10_NONE'];

function Row({ entry, rank, onSelect }) {
  const { account, score, playId, priority, factors, tierLabel, daysToRenewal } = entry;
  const openCases = entry.bundle.cases.filter((c) => c.status === 'open').length;
  const quiet = NO_ACTION_PLAYS.includes(playId) || entry.snoozed;

  return (
    <tr
      onClick={() => onSelect(account.id)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(account.id))}
      tabIndex={0}
      role="button"
      aria-label={`Open ${account.name}`}
      className={`cursor-pointer border-b border-slate-100 hover:bg-sky-50 focus:bg-sky-50 focus:outline-2 focus:-outline-offset-2 focus:outline-sky-600 ${
        quiet ? 'text-slate-500' : ''
      }`}
    >
      <td className="py-2.5 pl-4 pr-2 text-right tabular-nums text-xs text-slate-400">{rank ?? '—'}</td>
      <td className="py-2.5 pr-3">
        <div className={`text-sm ${quiet ? '' : 'font-medium text-slate-900'}`}>{account.name}</div>
        <div className="text-xs text-slate-400">
          {humanize(account.segment)} · {tierLabel} · {usd(account.annualPayrollVolume)}/yr
        </div>
      </td>
      <td className="py-2.5 pr-3 text-xs">{humanize(account.onboardingStage)}</td>
      <td className="py-2.5 pr-3">
        <BandPill band={score.band} score={score.total} />
      </td>
      <td className="py-2.5 pr-3 text-center text-sm tabular-nums">
        {openCases > 0 ? openCases : <span className="text-slate-300">0</span>}
      </td>
      <td className="py-2.5 pr-3 text-xs tabular-nums">
        {account.msaRenewalDate}
        {daysToRenewal <= 45 && <span className="ml-1.5 font-medium text-amber-700">{daysToRenewal}d</span>}
      </td>
      <td className="py-2.5 pr-3">
        <span className={`font-mono text-[11px] ${quiet ? 'text-slate-400' : 'text-slate-700'}`}>
          {playId ?? 'no play'}
        </span>
      </td>
      <td className="py-2.5 pr-4 text-right">
        <div className="text-sm font-medium tabular-nums text-slate-900">{priority.toFixed(1)}</div>
        <div className="text-[11px] tabular-nums text-slate-400">
          ({factors.risk.toFixed(1)}
          {factors.urgencyBonus > 0 && <span className="text-amber-700"> +{factors.urgencyBonus}</span>}) × {factors.value.toFixed(2)}
        </div>
      </td>
    </tr>
  );
}

export default function ListView({ queue, snoozed, showSnoozed, onToggleSnoozed, onSelect }) {
  const needsAttention = queue.filter((e) => !NO_ACTION_PLAYS.includes(e.playId)).length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Priority queue</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {needsAttention} of {queue.length + snoozed.length} accounts need a CSM this week ·{' '}
            {queue.length - needsAttention} routed to automation · {snoozed.length} snoozed
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={showSnoozed}
            onChange={onToggleSnoozed}
            className="h-4 w-4 rounded border-slate-300"
          />
          Show snoozed ({snoozed.length})
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[900px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <th className="py-2 pl-4 pr-2 text-right font-medium">#</th>
              <th className="py-2 pr-3 font-medium">Account</th>
              <th className="py-2 pr-3 font-medium">Stage</th>
              <th className="py-2 pr-3 font-medium">Health</th>
              <th className="py-2 pr-3 text-center font-medium">Cases</th>
              <th className="py-2 pr-3 font-medium">Renewal</th>
              <th className="py-2 pr-3 font-medium">Play</th>
              <th className="py-2 pr-4 text-right font-medium">Priority</th>
            </tr>
          </thead>
          <tbody>
            {queue.map((entry, i) => (
              <Row key={entry.account.id} entry={entry} rank={i + 1} onSelect={onSelect} />
            ))}
            {showSnoozed && snoozed.length > 0 && (
              <>
                <tr className="bg-slate-50">
                  <td colSpan={8} className="px-4 py-1.5 text-[11px] uppercase tracking-wide text-slate-400">
                    Snoozed — excluded from the queue
                  </td>
                </tr>
                {snoozed.map((entry) => (
                  <Row key={entry.account.id} entry={entry} rank={null} onSelect={onSelect} />
                ))}
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
