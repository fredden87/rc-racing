import { el } from '@/shared';

/** Text that only touches the DOM when it changes. */
export const live = (node: Element): ((value: string) => void) => {
  let last = '';
  return (value) => {
    if (value === last) return;
    last = value;
    node.textContent = value;
  };
};

export const text = (cls: string, tag: 'div' | 'span' | 'b' = 'span') => {
  const node = el(tag, { class: cls });
  return { node, set: live(node) };
};
