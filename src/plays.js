/**
 * Play selection. Ordered trigger evaluation, first match wins.
 *
 * The engine walks `playEvaluationOrder` and calls each play's `when`
 * predicate. Both the order and the predicates (with their thresholds) live in
 * config.js — this file contains no triggers and no numbers of its own. The
 * AI never reaches this code: it receives the playId this returns.
 */

import { plays as library, playEvaluationOrder } from './config.js';
import { daysUntil } from './dates.js';

/**
 * The facts a trigger predicate can read. Assembled from the account, the
 * signals scoring already derived, and the computed health score.
 */
export function buildPlayContext(bundle, scoreResult) {
  const { account } = bundle;
  const s = scoreResult.signals;

  return {
    healthScore: scoreResult.total,
    band: scoreResult.band.id,
    cadenceRatio: s.cadenceRatio,
    volumeChangePct: s.volumeChangePct,
    hasPipeline: s.hasPipeline,
    openCaseCount: s.openCaseCount,
    allOpenCasesLowSeverity: s.allOpenCasesLowSeverity,
    sharedThemeCaseCount: s.sharedThemeCaseCount,
    sharedThemeName: s.sharedThemeName,
    blockedItem: s.blockedItem,
    daysToRenewal: daysUntil(account.msaRenewalDate),
    daysSinceLastCsmTouch: account.daysSinceLastCsmTouch,
  };
}

/**
 * Select the play for one account.
 *
 * Returns the matched play, or a null play when nothing matches — an account
 * below the P10 health gate with no other trigger fired. The play tells the CSM
 * what to do; it does not affect where the account ranks.
 */
export function selectPlay(bundle, scoreResult) {
  const ctx = buildPlayContext(bundle, scoreResult);

  for (const playId of playEvaluationOrder) {
    const play = library[playId];
    if (!play) throw new Error(`playEvaluationOrder references unknown play "${playId}"`);
    if (play.when(ctx)) {
      return {
        playId: play.id,
        play,
        matchedOn: play.triggerLabel,
        context: ctx,
      };
    }
  }

  return {
    playId: null,
    play: null,
    matchedOn: 'No trigger matched',
    context: ctx,
  };
}

/** Every play, in evaluation order — for the prompt payload and the UI legend. */
export function playLibraryInOrder() {
  return playEvaluationOrder.map((id) => library[id]);
}
