import { el } from '@/shared';
import type { Competitor } from '@/features/race';
import type { GapBook } from '../timing';
import { shortName } from './order';
import { text } from './text';

export interface DuelBoard {
  readonly node: HTMLElement;
  update(now: number): void;
}

/** What a mechanic calls from the pit wall: the car ahead, the car behind, and what a lap does to both gaps. */
export const createDuelBoard = (competitors: readonly Competitor[], me: Competitor, gaps: GapBook): DuelBoard => {
  const row = (label: string) => {
    const name = text('hud-duel-name');
    const gap = text('', 'b');
    const trend = text('hud-duel-trend');
    return { node: el('div', { class: 'hud-duel-row' }, el('span', { class: 'hud-label', text: label }), name.node, gap.node, trend.node), name, gap, trend };
  };
  const ahead = row('Ahead');
  const behind = row('Behind');
  const node = el('div', { class: 'hud-duel hud-box' }, ahead.node, behind.node);
  node.hidden = true;

  const show = (to: ReturnType<typeof row>, rival: Competitor | undefined, now: number): boolean => {
    const chasing = to === ahead;
    const chase = !rival || rival.finished ? null : chasing ? gaps.chase(me.index, rival.index, now) : gaps.chase(rival.index, me.index, now);
    to.node.hidden = !rival || !chase;
    if (!rival || !chase) return false;
    to.name.set(shortName(rival));
    to.gap.set(chase.laps > 0 ? `${chase.laps}L` : chase.seconds.toFixed(1));
    const { trend } = chase;
    // Less than half a tenth a lap is the same pace.
    const even = trend === null || Math.abs(trend) < 0.05;
    to.trend.set(trend === null ? '' : even ? 'even' : `${trend > 0 ? '+' : '-'}${Math.abs(trend).toFixed(1)}/lap`);
    to.trend.node.classList.toggle('is-faster', !even && trend < 0 === chasing);
    to.trend.node.classList.toggle('is-slower', !even && trend < 0 !== chasing);
    return true;
  };

  return {
    node,
    update: (now) => {
      const at = (place: number): Competitor | undefined => competitors.find((c) => c.place === place);
      const front = show(ahead, at(me.place - 1), now);
      const rear = show(behind, at(me.place + 1), now);
      node.hidden = me.finished || !(front || rear);
    },
  };
};
