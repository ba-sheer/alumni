export const pager = (
  page: number,
  pages: number,
  href: (n: number) => string,
): string => {
  if (page < 2) return "";
  const nums = [...new Set([1, pages, page - 1, page, page + 1])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  let prev = 0;
  const out: string[] = [];
  for (const n of nums) {
    if (n - prev > 1)
      out.push('<span class="gap" aria-hidden="true">&hellip;</span>');
    out.push(
      n === page
        ? `<span class ="page current" aria-current="page">${n}</span>`
        : `<a class="page" href="${href(n)}">${n}</a>`,
    );
    prev = n;
  }
  const step = (n: number, label: string, rel: string) =>
    `<a class="page" href="${href(n)}" rel="${rel}">${n}</a>`;
  return `<nav class="pager" aria-label="Pages">${page > 1 ? step(page - 1, "Previous", "prev") : ""}${out.join("")}${page < pages ? step(page + 1, "Next", "next") : ""}</nav>`;
};
