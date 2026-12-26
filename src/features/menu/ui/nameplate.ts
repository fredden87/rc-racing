import type { BrandId } from '@/shared';
import { BRANDS, el } from '@/shared';

/** The name of a firm in its own colours, as on its banners. */
export const nameplate = (id: BrandId): HTMLElement => {
  const brand = BRANDS.find((b) => b.id === id);
  return el('span', { class: 'nameplate', style: `background: ${brand?.back}; color: ${brand?.ink}; border-color: ${brand?.bar}`, text: brand?.name ?? '' });
};
