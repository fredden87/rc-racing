import type { SliceContext } from '@/shared';
import { el } from '@/shared';
import { CARS, defaultSetup } from '@/features/cars';
import { RaceControlService } from '@/features/race';
import type { PowerType } from '@/features/powertrain';
import { TRACKS } from '@/features/tracks';

const NAMES = ['Juno Park', 'Teo Marsh', 'Ines Calder', 'Bo Lindqvist', 'Priya Dass'];

export const registerMenu = (ctx: SliceContext): void => {
  const race = ctx.services.get(RaceControlService);
  const startQuick = (power: PowerType): void => {
    const spec = CARS[0];
    const track = TRACKS[0];
    if (!spec || !track) return;
    race.start({
      mode: 'quick', trackId: track.id, time: 'morning', limit: { kind: 'time', seconds: 60 }, start: 'grid', difficulty: 'medium', seed: 7,
      assists: { steering: 0.5, stability: 0.5 },
      entries: [...NAMES.map((name, i) => {
        const c = CARS[i % CARS.length] ?? spec;
        return { name, driver: 'ai' as const, carId: c.id, power: i % 2 ? 'nitro' as const : 'electric' as const, setup: defaultSetup(c),
          look: { livery: c.liveries[0]?.id ?? '', custom: null, number: 10 + i }, skill: i / 5 };
      }), { name: 'You', driver: 'player', carId: spec.id, power, setup: defaultSetup(spec), look: { livery: 'tangerine', custom: null, number: 7 }, skill: 0 }],
    });
    ctx.nav.go('race');
  };
  ctx.screens.add({
    id: 'menu',
    mount: (root) => {
      root.append(
        el('button', { text: 'Race electric', onclick: () => startQuick('electric') }),
        el('button', { text: 'Race nitro', onclick: () => startQuick('nitro') }),
      );
      return () => undefined;
    },
  });
  ctx.screens.add({ id: 'race', mount: () => () => undefined });
};
