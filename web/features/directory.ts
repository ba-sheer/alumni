import { isCard, renderCard } from "../components/profile-card.ts";
import type { Card } from "../components/profile-card.ts";
import { notice, skeleton } from "../lib/dom.ts";
type Popup =
  | { status: "closed" }
  | { status: "loading"; trigger: HTMLButtonElement }
  | { status: "ready"; trigger: HTMLButtonElement; card: Card }
  | { status: "error"; trigger: HTMLButtonElement; message: string };

async function fetchCard(
  id: string,
  signal: AbortSignal,
): Promise<Card | null> {
  const res = await fetch(`/directory/${encodeURIComponent(id)}/card.json`, {
    headers: { accept: "application/json" },
    signal,
  });
  const data: unknown = res.ok ? await res.json() : null;
  return isCard(data) ? data : null;
}

export function initDirectory(): void {
  const dialogEl = document.getElementById("card"),
    bodyEl = dialogEl?.querySelector(".body");
  if (
    !(dialogEl instanceof HTMLDialogElement) ||
    !(bodyEl instanceof HTMLElement)
  )
    return;
  const dialog = dialogEl,
    body = bodyEl;
  let state: Popup = { status: "closed" };
  let inflight: AbortController | null = null;

  const paint = (): void => {
    body.setAttribute("aria-busy", String(state.status === "loading"));
    switch (state.status) {
      case "closed":
        body.replaceChildren();
        break;
      case "loading":
        body.replaceChildren(skeleton());
        break;
      case "ready":
        body.replaceChildren(renderCard(state.card));
        break;
      case "error":
        body.replaceChildren(notice(state.message));
        break;
    }
  };
  const transition = (next: Popup): void => {
    state = next;
    paint();
  };
  const triggers = (): HTMLButtonElement[] => [
    ...document.querySelectorAll<HTMLButtonElement>(".open"),
  ];

  /** Latest selection wins: starting a new load aborts the previous one, and an aborted load never paints. */
  const select = async (
    trigger: HTMLButtonElement,
    pushHistory: boolean,
  ): Promise<void> => {
    inflight?.abort();
    const mine = new AbortController();
    inflight = mine;
    transition({ status: "loading", trigger });
    if (!dialog.open) {
      dialog.showModal();
      if (pushHistory) history.pushState({ card: true }, "");
    }
    try {
      const card = await fetchCard(trigger.dataset["id"] ?? "", mine.signal);
      if (!mine.signal.aborted)
        transition(
          card
            ? { status: "ready", trigger, card }
            : {
                status: "error",
                trigger,
                message: "This profile is no longer available.",
              },
        );
    } catch {
      if (!mine.signal.aborted)
        transition({
          status: "error",
          trigger,
          message:
            "Could not load this profile. Check your connection and try again.",
        });
    }
  };
  const step = (delta: number): void => {
    if (state.status === "closed") return;
    const list = triggers(),
      at = list.indexOf(state.trigger),
      next = list[at + delta];
    if (at >= 0 && next) void select(next, false);
  };

  document.addEventListener("click", (e) => {
    const open = e.target instanceof Element ? e.target.closest(".open") : null;
    if (open instanceof HTMLButtonElement) void select(open, true);
  });
  dialog.addEventListener("click", (e) => {
    const t = e.target;
    if (t === dialog || (t instanceof Element && t.closest("[data-close]")))
      dialog.close();
    const s = t instanceof Element ? t.closest("[data-step]") : null;
    if (s instanceof HTMLElement) step(Number(s.dataset["step"]));
  });
  document.addEventListener("keydown", (e) => {
    if (dialog.open && (e.key === "ArrowRight" || e.key === "ArrowLeft"))
      step(e.key === "ArrowRight" ? 1 : -1);
  });
  dialog.addEventListener("close", () => {
    inflight?.abort();
    inflight = null;
    const trigger = state.status === "closed" ? null : state.trigger;
    transition({ status: "closed" });
    if ((history.state as { card?: boolean } | null)?.card) history.back();
    trigger?.focus();
  });
  addEventListener("popstate", () => {
    if (dialog.open) dialog.close();
  });
}
