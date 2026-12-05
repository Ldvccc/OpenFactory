"use client";

// Global search of the top bar: pages, sections of a page and a few actions (see SEARCH_ITEMS).
// Ctrl+K / Cmd+K focuses it; arrows move, Enter opens, Escape clears then closes.

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SEARCH_ITEMS, type SearchItem } from "./nav";
import { PixelIcon } from "./Pixel";
import { toggleTheme } from "./ThemeToggle";

const GROUP_ORDER = ["Plant", "Supervision", "Settings", "Actions"];

/** Lower case, without accents: "Équipe" matches "equipe". */
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Relevance of an item for a query; 0 = not shown. Every word of the query must match somewhere. */
function score(item: SearchItem, words: string[]) {
  const label = norm(item.label);
  const labelWords = label.split(/[^a-z0-9]+/);
  const rest = norm(`${item.group} ${item.hint}`);
  let total = 0;
  for (const w of words) {
    if (label.startsWith(w)) total += 8;
    else if (labelWords.some((lw) => lw.startsWith(w))) total += 5;
    else if (label.includes(w)) total += 3;
    else if (rest.split(/\s+/).some((h) => h.startsWith(w))) total += 2;
    else if (rest.includes(w)) total += 1;
    else return 0;
  }
  return total;
}

const noSubscribe = () => () => {};
const isMac = () => /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

export default function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const mac = useSyncExternalStore(noSubscribe, isMac, () => false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Results: everything (by category) for an empty query, else the matches sorted by relevance.
  const results = useMemo(() => {
    const words = norm(query).trim().split(/\s+/).filter(Boolean);
    const scored = SEARCH_ITEMS.map((item) => ({ item, s: words.length ? score(item, words) : 1 })).filter((r) => r.s > 0);
    const best = new Map<string, number>();
    for (const r of scored) best.set(r.item.group, Math.max(best.get(r.item.group) ?? 0, r.s));
    const groupRank = (g: string) => (words.length ? -(best.get(g) ?? 0) * 10 : 0) + GROUP_ORDER.indexOf(g);
    return scored
      .sort((a, b) => groupRank(a.item.group) - groupRank(b.item.group) || (words.length ? b.s - a.s : 0))
      .map((r) => r.item);
  }, [query]);

  const current = Math.min(active, Math.max(0, results.length - 1));

  // Keep the highlighted result visible while moving with the arrows.
  useEffect(() => {
    list.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current, open]);

  const close = () => {
    setOpen(false);
    setActive(0);
  };

  const run = (item: SearchItem) => {
    setQuery("");
    close();
    input.current?.blur();
    if (item.action === "theme") toggleTheme();
    else if (item.href) {
      // Same page, other section: scroll to it (the router does not scroll to a hash on the same page).
      const [path, hash] = item.href.split("#");
      if (hash && path === pathname) document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
      router.push(item.href);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (!results.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((current + step + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && results[current]) run(results[current]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (query) {
        setQuery("");
        setActive(0);
      } else {
        close();
        input.current?.blur();
      }
    }
  };

  const showList = open;

  return (
    <div className="relative ml-auto w-full max-w-sm">
      <div className="flex items-center gap-2 border border-line bg-paper px-3 py-1.5 focus-within:border-acid/60">
        <PixelIcon name="search" size={12} className="text-muted" />
        <input
          ref={input}
          value={query}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[current] ? `${listId}-${current}` : undefined}
          aria-label="Search a page or a tool"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={close}
          onKeyDown={onKeyDown}
          placeholder="Search a page or a tool…"
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted"
        />
        <kbd className="hidden border border-line px-1.5 font-mono text-[10px] text-muted sm:inline" title={mac ? "Cmd + K" : "Ctrl + K"}>
          {mac ? "⌘K" : "Ctrl K"}
        </kbd>
      </div>

      {showList && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 border border-line bg-paper shadow-2xl">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-[13px] text-muted">
              No page or tool matches “{query.trim()}”.
            </p>
          ) : (
            <ul ref={list} id={listId} role="listbox" aria-label="Search results" className="max-h-[min(420px,70vh)] overflow-y-auto py-1">
              {results.map((r, i) => {
                const header = i === 0 || r.group !== results[i - 1].group;
                const selected = i === current;
                return (
                  <li key={r.id} role="presentation">
                    {header && <p className="eyebrow px-3 pb-1 pt-2.5 text-[10px]!">{r.group}</p>}
                    <div
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={selected}
                      data-index={i}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        run(r);
                      }}
                      onMouseMove={() => i !== current && setActive(i)}
                      className={`relative flex cursor-pointer items-center gap-2.5 px-3 py-2 text-[13px] ${selected ? "bg-acid/10 text-ink" : "text-ink-soft"}`}
                    >
                      {selected && <span className="absolute inset-y-1 left-0 w-0.5 bg-acid" />}
                      <PixelIcon name={r.icon} size={12} className={selected ? "text-acid" : "text-muted"} />
                      <span className="flex-1 truncate">{r.label}</span>
                      {r.action ? (
                        <span className="font-mono text-[10px] text-muted">action</span>
                      ) : (
                        <span className="font-mono text-[10px] text-muted">{r.href}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="flex items-center gap-3 border-t border-line px-3 py-1.5 font-mono text-[10px] text-muted">
            <span>↑↓ move</span>
            <span>↵ open</span>
            <span>esc close</span>
          </p>
        </div>
      )}
    </div>
  );
}
