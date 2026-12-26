type Child = Node | string | null | undefined | false;
type Props = Partial<{
  class: string;
  text: string;
  title: string;
  type: string;
  value: string;
  disabled: boolean;
  style: string;
  onclick: (e: MouseEvent) => void;
  oninput: (e: Event) => void;
  onchange: (e: Event) => void;
}> & { readonly attrs?: Readonly<Record<string, string>> };

/** Small typed element builder. Text is always set as text, never parsed as HTML. */
export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  const { class: cls, text, style, attrs, ...rest } = props;
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  if (style) node.style.cssText = style;
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  Object.assign(node, rest);
  for (const c of children) if (c) node.append(c);
  return node;
};

/** Where displays over the race go: like the menus it is scaled with the window, see `menu/scale.ts`. */
export const overlay = (): HTMLElement => document.getElementById('over') ?? document.body;

/** Adds a slice's stylesheet once. */
export const addStyles = (id: string, css: string): void => {
  if (document.getElementById(`css-${id}`)) return;
  const s = document.createElement('style');
  s.id = `css-${id}`;
  s.textContent = css;
  document.head.append(s);
};
