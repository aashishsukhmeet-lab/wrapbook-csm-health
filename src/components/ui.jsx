/** Small shared presentation pieces. No logic beyond formatting. */

const BAND_STYLE = {
  healthy: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
  watch: 'bg-amber-100 text-amber-800 ring-amber-600/20',
  at_risk: 'bg-orange-100 text-orange-900 ring-orange-600/20',
  critical: 'bg-red-100 text-red-800 ring-red-600/20',
};

export function BandPill({ band, score }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
        BAND_STYLE[band.id] ?? 'bg-slate-100 text-slate-700 ring-slate-500/20'
      }`}
    >
      {band.label}
      {score != null && <span className="tabular-nums opacity-70">{score.toFixed(0)}</span>}
    </span>
  );
}

const SEVERITY_STYLE = {
  critical: 'bg-red-100 text-red-800',
  high: 'bg-orange-100 text-orange-900',
  medium: 'bg-amber-100 text-amber-900',
  low: 'bg-slate-100 text-slate-600',
};

export function SeverityPill({ severity }) {
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${SEVERITY_STYLE[severity]}`}>{severity}</span>
  );
}

const STATUS_STYLE = {
  complete: 'text-emerald-700',
  in_progress: 'text-sky-700',
  blocked: 'text-red-700 font-medium',
  not_started: 'text-slate-400',
};

const STATUS_MARK = { complete: '✓', in_progress: '◐', blocked: '✕', not_started: '○' };

export function ChecklistRow({ item }) {
  return (
    <li className="flex gap-2.5 py-1.5">
      <span className={`w-3 shrink-0 text-center ${STATUS_STYLE[item.status]}`}>{STATUS_MARK[item.status]}</span>
      <div className="min-w-0">
        <div className={`text-sm ${STATUS_STYLE[item.status]}`}>{item.label}</div>
        {item.blockedReason && (
          <div className="mt-0.5 text-xs text-red-700">
            <span className="font-medium uppercase tracking-wide">{item.blockedSide}-side</span> — {item.blockedReason}
          </div>
        )}
        {item.completedDate && <div className="text-xs text-slate-400">{item.completedDate}</div>}
      </div>
    </li>
  );
}

/** Proportion bar for a score component. */
export function Bar({ earned, available }) {
  const pct = available > 0 ? Math.max(0, Math.min(100, (earned / available) * 100)) : 0;
  const tone = pct >= 90 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-500' : pct > 0 ? 'bg-orange-500' : 'bg-red-500';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export const humanize = (s) => (s ? s.replace(/_/g, ' ') : '—');
