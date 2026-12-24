const METAL = ['#d9a531', '#b9c0c6', '#b27443'] as const;
const SHADE = ['#a97a1c', '#878f96', '#84502a'] as const;

/** The cup for a place on the podium, null for any other. */
export const trophy = (place: number | null, size: number): SVGSVGElement | null => {
  const metal = METAL[(place ?? 0) - 1];
  const shade = SHADE[(place ?? 0) - 1];
  if (!metal || !shade) return null;
  const make = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Readonly<Record<string, string>>): SVGElementTagNameMap[K] => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    return node;
  };
  const svg = make('svg', { viewBox: '0 0 64 72', width: String((size * 64) / 72), height: String(size), class: 'trophy', role: 'img', 'aria-label': ['Gold cup', 'Silver cup', 'Bronze cup'][(place ?? 1) - 1] ?? '' });
  const number = make('text', { x: '32', y: '67', 'text-anchor': 'middle', 'font-size': '10', 'font-weight': '800', fill: '#f4f0e6' });
  number.textContent = String(place);
  svg.append(
    // Handles, bowl with its shaded side, stem, foot and the plinth with the place on it.
    make('path', { d: 'M17 9H6c0 13 4 20 13 22M47 9h11c0 13-4 20-13 22', fill: 'none', stroke: shade, 'stroke-width': '4' }),
    make('path', { d: 'M15 4h34c0 20-4 33-17 36C19 37 15 24 15 4z', fill: metal }),
    make('path', { d: 'M38 4h11c0 20-4 33-17 36 5-8 7-20 6-36z', fill: shade }),
    make('path', { d: 'M29 38h6l1 10h-8z', fill: shade }),
    make('path', { d: 'M22 48h20v5H22z', fill: metal }),
    make('path', { d: 'M17 55h30v15H17z', fill: '#2a3037' }),
    number,
  );
  return svg;
};
