/**
 * Single-page shell: priority queue, click through to one account.
 *
 * Snooze is held in component state and applied to the fixture before scoring,
 * so snoozing genuinely removes the account from the queue rather than just
 * hiding a row. In production this would write back to the system of record.
 */

import { useMemo, useState } from 'react';
import { accounts, projects, cases, checklistItems } from './data.js';
import { buildQueue } from './priority.js';
import { daysFromNow } from './dates.js';
import { ui } from './config.js';
import narratives from './narratives.json';
import ListView from './components/ListView.jsx';
import DetailView from './components/DetailView.jsx';

function bookWith(snoozeOverrides) {
  return accounts.map((base) => {
    const account = base.id in snoozeOverrides ? { ...base, snoozedUntil: snoozeOverrides[base.id] } : base;
    return {
      account,
      projects: projects.filter((x) => x.accountId === account.id),
      cases: cases.filter((x) => x.accountId === account.id),
      checklist: checklistItems.filter((x) => x.accountId === account.id),
    };
  });
}

export default function App() {
  const [snoozeOverrides, setSnoozeOverrides] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [showSnoozed, setShowSnoozed] = useState(false);

  const { all, queue, noAction, snoozed } = useMemo(() => buildQueue(bookWith(snoozeOverrides)), [snoozeOverrides]);
  const selected = all.find((e) => e.account.id === selectedId) ?? null;

  const snooze = (id) => setSnoozeOverrides((s) => ({ ...s, [id]: daysFromNow(ui.snoozeDurationDays) }));
  const unsnooze = (id) => setSnoozeOverrides((s) => ({ ...s, [id]: null }));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-4">
          <h1 className="text-base font-semibold">Wrapbook — CSM Account Health</h1>
          <p className="text-xs text-slate-500">
            Book of {accounts.length} production companies · ranked by (risk + renewal urgency) × value
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        {selected ? (
          <DetailView
            entry={selected}
            narrative={narratives[selected.account.id]}
            onBack={() => setSelectedId(null)}
            onSnooze={snooze}
            onUnsnooze={unsnooze}
            snoozeDays={ui.snoozeDurationDays}
          />
        ) : (
          <ListView
            queue={queue}
            noAction={noAction}
            snoozed={snoozed}
            showSnoozed={showSnoozed}
            onToggleSnoozed={() => setShowSnoozed((v) => !v)}
            onSelect={setSelectedId}
          />
        )}
      </main>
    </div>
  );
}
