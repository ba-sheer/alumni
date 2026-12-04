export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

const SAFE_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);
export const safeHref = (href: string): string | null => {
  try {
    return SAFE_PROTOCOLS.has(new URL(href).protocol) ? href : null;
  } catch {
    return null;
  }
};

export const notice = (text: string): HTMLElement => {
  const p = el("p", "notice error", text);
  p.setAttribute("role", "alert");
  return p;
};
export const skeleton = (): HTMLElement => {
  const d = el("div", "skeleton");
  d.setAttribute("role", "status");
  d.setAttribute("aria-label", "Loading profile");
  return d;
};
