import type { Competitor } from '@/features/race';
import { clamp01, el, speedNumber, speedUnit } from '@/shared';
import type { EnergyBook } from '../timing';
import { bentState } from '../timing';
import { text } from './text';

/** Speed, revs, energy and heat of the driver's own car. */
export const createGauge = (me: Competitor, energy: EnergyBook, breakages: boolean): { readonly node: HTMLElement; update(): void } => {
  const nitro = me.entry.power === 'nitro';
  const dial = el('div', { class: 'hud-dial' });
  dial.innerHTML =
    '<svg viewBox="0 0 160 112" aria-hidden="true"><path class="rail" d="M28 100A60 60 0 1 1 132 100"/><path class="rev" d="M28 100A60 60 0 1 1 132 100" pathLength="100" stroke-dasharray="100 200" stroke-dashoffset="100"/></svg>';
  const rev = dial.querySelector('.rev') as SVGPathElement;
  const speed = text('');
  const unit = text('');
  const gear = text('hud-gear');
  dial.append(el('div', { class: 'hud-speed' }, speed.node, unit.node), nitro ? gear.node : el('span', { class: 'hud-label hud-power', text: 'Electric' }));
  const energyValue = text('');
  const energyRow = el('div', { class: 'hud-row' }, el('span', { class: 'hud-label', text: nitro ? 'Fuel' : 'Battery' }), energyValue.node);
  const energyFill = el('i');
  const energyBar = el('div', { class: 'hud-bar' }, energyFill);
  const tempValue = text('');
  const tempRow = el('div', { class: 'hud-row' }, el('span', { class: 'hud-label', text: nitro ? 'Engine' : 'Motor' }), tempValue.node);
  const armsValue = text('');
  const armsRow = el('div', { class: 'hud-row' }, el('span', { class: 'hud-label', text: 'Arms' }), armsValue.node);
  const node = el('div', { class: 'hud-gauge hud-box' }, dial, energyRow, energyBar, tempRow, ...(breakages ? [armsRow] : []));

  const update = (): void => {
    const power = me.car.powertrain.state;
    speed.set(String(speedNumber(me.car.speed)));
    unit.set(speedUnit());
    const revs = clamp01(power.rpm / power.rpmMax);
    rev.setAttribute('stroke-dashoffset', (100 - revs * 100).toFixed(0));
    rev.classList.toggle('is-high', revs > 0.85);
    gear.set(nitro ? `Gear ${power.gear}` : '');
    const laps = energy.lapsLeft(power.energy);
    const estimate = laps === null ? '' : ` / ${laps < 3 ? laps.toFixed(1) : Math.floor(laps)} laps`;
    energyValue.set(`${Math.ceil(power.energy * 100)}%${estimate}`);
    energyFill.style.transform = `scaleX(${power.energy.toFixed(3)})`;
    energyBar.classList.toggle('is-low', power.energy < 0.2);
    tempValue.set(`${Math.round(power.temperature)} °C`);
    tempRow.classList.toggle('is-warn', power.temperature >= power.warnTemperature);
    tempRow.classList.toggle('is-hot', power.derate > 0.2);
    if (!breakages) return;
    const bent = bentState(me.car.wheels);
    armsValue.set(bent || 'Straight');
    armsRow.classList.toggle('is-warn', bent !== '');
  };

  return { node, update };
};
