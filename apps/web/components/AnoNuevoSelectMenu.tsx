"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Menú desplegable propio del tema Año Nuevo. La lista que abre un <select> nativo no se puede diseñar,
 * así que con este tema se intercepta el clic y se muestra un menú con el mismo contenido; al elegir, se
 * cambia el <select> real y se dispara su evento `change`, de modo que nada del resto de la app se entera.
 */

type Item =
  | { kind: "group"; label: string }
  | { kind: "option"; label: string; index: number; disabled: boolean; selected: boolean };

function readItems(select: HTMLSelectElement): Item[] {
  const items: Item[] = [];
  const pushOption = (o: HTMLOptionElement, disabledByGroup = false) =>
    items.push({ kind: "option", label: o.textContent?.trim() || " ", index: o.index, disabled: o.disabled || disabledByGroup, selected: o.selected });
  for (const child of Array.from(select.children)) {
    if (child instanceof HTMLOptGroupElement) {
      items.push({ kind: "group", label: child.label });
      for (const o of Array.from(child.children)) if (o instanceof HTMLOptionElement) pushOption(o, child.disabled);
    } else if (child instanceof HTMLOptionElement) {
      pushOption(child);
    }
  }
  return items;
}

function skinActive() {
  return document.documentElement.dataset.skin === "anonuevo";
}

function isEnhanceable(el: EventTarget | null): el is HTMLSelectElement {
  return el instanceof HTMLSelectElement && !el.multiple && el.size <= 1 && !el.disabled && !el.closest("[data-native-select]");
}

export function AnoNuevoSelectMenu() {
  const [open, setOpen] = useState<{ select: HTMLSelectElement; items: Item[] } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; minWidth: number; maxHeight: number; up: boolean } | null>(null);
  const [active, setActive] = useState(-1);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef<typeof open>(null);
  openRef.current = open;
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const close = useCallback((refocus = false) => {
    setOpen((current) => {
      if (refocus) current?.select.focus({ preventScroll: true });
      return null;
    });
    setPos(null);
    setActive(-1);
  }, []);

  const openFor = useCallback((select: HTMLSelectElement) => {
    const items = readItems(select);
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    setOpen({ select, items });
    setActive(items.findIndex((i) => i.kind === "option" && i.selected));
  }, []);

  const choose = useCallback((select: HTMLSelectElement, index: number) => {
    if (select.selectedIndex !== index) {
      select.selectedIndex = index;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    close(true);
  }, [close]);

  // Intercepta el clic y el teclado de los <select> mientras el tema está activo.
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (!skinActive() || e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      const select = target?.closest?.("select") ?? null;
      if (menuRef.current && target && menuRef.current.contains(target)) return;
      if (isEnhanceable(select)) {
        e.preventDefault();
        select.focus({ preventScroll: true });
        if (openRef.current?.select === select) close(); else openFor(select);
        return;
      }
      if (openRef.current) close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!skinActive()) return;
      if (open) return;
      if (isEnhanceable(e.target) && (e.key === "Enter" || e.key === " " || (e.altKey && e.key === "ArrowDown"))) {
        e.preventDefault();
        openFor(e.target);
      }
    };
    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, openFor, close]);

  // Posición: debajo del selector, o encima si abajo no entra.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = open.select.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const up = below < 200 && above > below;
      const maxHeight = Math.max(140, Math.min(340, up ? above : below));
      const minWidth = Math.max(rect.width, 150);
      const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - minWidth - 8));
      setPos({ left, top: up ? rect.top - 6 : rect.bottom + 6, minWidth, maxHeight, up });
    };
    place();
    window.addEventListener("resize", place);
    const onScroll = (e: Event) => { if (!(menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target))) close(); };
    window.addEventListener("scroll", onScroll, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", onScroll, true); };
  }, [open, close]);

  // Teclado dentro del menú abierto.
  useEffect(() => {
    if (!open) return;
    const options = open.items.map((it, i) => (it.kind === "option" && !it.disabled ? i : -1)).filter((i) => i >= 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); return; }
      if (e.key === "Tab") { close(); return; }
      const at = options.indexOf(active);
      if (e.key === "ArrowDown") { e.preventDefault(); setActive(options[Math.min(options.length - 1, at + 1)] ?? options[0] ?? -1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive(options[Math.max(0, at - 1)] ?? options[0] ?? -1); }
      else if (e.key === "Home") { e.preventDefault(); setActive(options[0] ?? -1); }
      else if (e.key === "End") { e.preventDefault(); setActive(options[options.length - 1] ?? -1); }
      else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const it = open.items[active];
        if (it?.kind === "option") choose(open.select, it.index);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        const next = options.find((i) => i > active && (open.items[i] as { label: string }).label.toLowerCase().startsWith(e.key.toLowerCase()))
          ?? options.find((i) => (open.items[i] as { label: string }).label.toLowerCase().startsWith(e.key.toLowerCase()));
        if (next !== undefined) setActive(next);
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, active, choose, close]);

  // El elemento activo siempre a la vista.
  useEffect(() => {
    if (!open || !menuRef.current) return;
    menuRef.current.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, pos]);

  if (!open || !pos) return null;
  return createPortal(
    <div
      ref={menuRef}
      className={`ny-menu ${theme}${pos.up ? " up" : ""}`}
      role="listbox"
      style={{ left: pos.left, top: pos.top, minWidth: pos.minWidth, maxHeight: pos.maxHeight, transform: pos.up ? "translateY(-100%)" : undefined }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {open.items.map((item, i) =>
        item.kind === "group" ? (
          <div key={i} className="ny-menu-group" role="presentation">{item.label}</div>
        ) : (
          <div
            key={i}
            data-i={i}
            role="option"
            aria-selected={item.selected}
            aria-disabled={item.disabled || undefined}
            className={`ny-menu-item${item.selected ? " selected" : ""}${i === active ? " active" : ""}${item.disabled ? " disabled" : ""}`}
            onMouseEnter={() => !item.disabled && setActive(i)}
            onClick={() => !item.disabled && choose(open.select, item.index)}
          >
            <span className="ny-menu-label">{item.label}</span>
            {item.selected ? <span className="ny-menu-check" aria-hidden="true">✦</span> : null}
          </div>
        ),
      )}
    </div>,
    document.body,
  );
}
