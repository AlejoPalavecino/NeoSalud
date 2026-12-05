"use client";

/* Desplegable propio (misma pieza que maqueta/app.js, «DESPLEGABLE PROPIO»).
   Se usa igual que <select>: mismas props y <option> como hijos. El <select> nativo queda oculto pero
   presente: conserva id, name, value y el evento change, así los formularios de servidor, los rótulos
   <label htmlFor> y los guardados no cambian. Lo visible es un botón con su lista: buscador con más de
   6 opciones, flechas, Inicio/Fin, Enter, Esc y búsqueda por inicial con la lista cerrada. */

import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";

type Opt = { value: string; label: string; disabled: boolean };

function textOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((x) => (typeof x === "string" || typeof x === "number" ? String(x) : ""))
    .join("");
}

function flatten(children: ReactNode): Opt[] {
  const out: Opt[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const el = child as ReactElement<{ value?: unknown; children?: ReactNode; disabled?: boolean }>;
    if (el.type === "option") {
      const label = textOf(el.props.children);
      out.push({
        value: el.props.value === undefined ? label : String(el.props.value),
        label,
        disabled: Boolean(el.props.disabled),
      });
    } else if (el.type === "optgroup" || el.type === Fragment) {
      out.push(...flatten(el.props.children));
    }
  });
  return out;
}

const fold = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const valueSetter = () => Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;

export function Select(props: SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLSelectElement> }) {
  const {
    className = "",
    children,
    value,
    defaultValue,
    onChange,
    disabled,
    id,
    style,
    ref,
    ...rest
  } = props;
  const options = flatten(children);
  const controlled = value !== undefined;
  const [inner, setInner] = useState(() => String(defaultValue ?? options[0]?.value ?? ""));
  const current = controlled ? String(value ?? "") : inner;
  const selected = options.find((o) => o.value === current);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hl, setHl] = useState(0);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; minWidth: number } | null>(
    null,
  );
  const nativeRef = useRef<HTMLSelectElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/:/g, "");
  const btnId = `dd-${uid}`;
  const listId = `${btnId}-list`;
  const searchable = options.length > 6;
  // «Sin responder» (valor vacío) queda siempre a mano, aunque no coincida con la búsqueda.
  const shown = query
    ? options.filter((o) => o.value === "" || fold(o.label).includes(fold(query)))
    : options;
  const compact = className.includes("yn-other");

  // Nombre accesible: el <label htmlFor> del <select> más el valor elegido. Tocar el rótulo enfoca el botón.
  const ariaLabel = rest["aria-label"];
  useEffect(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const lab = id ? document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(id)}"]`) : null;
    if (!lab) {
      if (ariaLabel) btn.setAttribute("aria-label", ariaLabel);
      return;
    }
    if (!lab.id) lab.id = `${id}-lab`;
    btn.setAttribute("aria-labelledby", `${lab.id} ${btn.id}`);
    const onClick = (e: MouseEvent) => {
      e.preventDefault();
      btn.focus();
    };
    lab.addEventListener("click", onClick);
    return () => lab.removeEventListener("click", onClick);
  }, [id, ariaLabel]);

  // Fijo a la ventana: no lo recortan paneles ni diálogos. Se abre hacia arriba si abajo no entra.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r) return;
      const minWidth = Math.max(r.width, 200);
      const left = Math.max(8, Math.min(r.left, window.innerWidth - minWidth - 8));
      const below = window.innerHeight - r.bottom - 8;
      const h = Math.min(menuRef.current?.scrollHeight ?? 320, 320);
      setPos(
        below < h && r.top > below
          ? { left, bottom: window.innerHeight - r.top + 6, minWidth }
          : { left, top: r.bottom + 6, minWidth },
      );
    };
    place();
    const onScroll = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) place();
    };
    const onResize = () => setOpen(false);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector(".is-hl")?.scrollIntoView({ block: "nearest" });
  }, [open, hl, query]);

  const openMenu = () => {
    if (disabled) return;
    setQuery("");
    setHl(
      Math.max(
        0,
        options.findIndex((o) => o.value === current),
      ),
    );
    setOpen(true);
  };

  const close = (focus: boolean) => {
    setOpen(false);
    setPos(null);
    if (focus) btnRef.current?.focus();
  };

  // Elegir escribe en el <select> y dispara change: React llama al onChange de quien lo usa.
  const choose = (o: Opt) => {
    close(true);
    const el = nativeRef.current;
    if (!el || o.disabled || o.value === current) return;
    valueSetter()?.call(el, o.value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  const onKey = (e: KeyboardEvent) => {
    const k = e.key;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(k)) {
        e.preventDefault();
        openMenu();
      } else if (k.length === 1 && /\S/.test(k)) {
        const from = options.findIndex((o) => o.value === current) + 1;
        const hit = [...options.slice(from), ...options.slice(0, from)].find(
          (o) => !o.disabled && fold(o.label).startsWith(fold(k)),
        );
        if (hit) choose(hit);
      }
      return;
    }
    const n = shown.length;
    if (k === "ArrowDown" || k === "ArrowUp") {
      e.preventDefault();
      if (n) setHl((h) => (h + (k === "ArrowDown" ? 1 : n - 1)) % n);
    } else if ((k === "Home" || k === "End") && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      setHl(k === "Home" ? 0 : n - 1);
    } else if (k === "Enter") {
      e.preventDefault();
      const o = shown[hl];
      if (o) choose(o);
    } else if (k === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (k === "Tab") {
      close(false);
    }
  };

  const active = open && shown[hl] ? `${btnId}-o${options.indexOf(shown[hl])}` : undefined;

  return (
    <div
      className={`dd${compact ? " dd-compact" : ""}${className.includes("is-on") ? " is-on" : ""}`}
      style={style}
    >
      <select
        {...rest}
        ref={(el) => {
          nativeRef.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) ref.current = el;
        }}
        id={id}
        className={`${className} dd-native`}
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        {...(controlled ? { value } : { defaultValue })}
        onFocus={() => btnRef.current?.focus()}
        onChange={(e) => {
          if (!controlled) setInner(e.target.value);
          onChange?.(e);
        }}
      >
        {children}
      </select>
      <button
        ref={btnRef}
        id={btnId}
        type="button"
        className={`dd-btn${current === "" ? " is-empty" : ""}${className.includes("num") ? " num" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && !searchable ? active : undefined}
        disabled={disabled}
        onClick={() => (open ? close(true) : openMenu())}
        onKeyDown={onKey}
      >
        <span className="dd-value">{selected?.label || "Sin responder"}</span>
        <svg
          className="dd-caret"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="dd-menu"
            style={
              pos
                ? { left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: pos.minWidth }
                : { visibility: "hidden" }
            }
            onMouseDown={(e) => e.preventDefault()}
          >
            {searchable && (
              <div className="dd-search">
                <input
                  className="input"
                  type="text"
                  placeholder="Buscar…"
                  aria-label="Buscar opción"
                  aria-controls={listId}
                  aria-activedescendant={active}
                  autoComplete="off"
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHl(0);
                  }}
                  onKeyDown={onKey}
                />
              </div>
            )}
            <ul className="dd-list" role="listbox" id={listId}>
              {shown.length ? (
                shown.map((o, k) => {
                  const i = options.indexOf(o);
                  return (
                    <li
                      key={`${i}-${o.value}`}
                      id={`${btnId}-o${i}`}
                      role="option"
                      aria-selected={o.value === current}
                      aria-disabled={o.disabled || undefined}
                      className={`dd-opt${k === hl ? " is-hl" : ""}${o.value === "" ? " is-blank" : ""}`}
                      onClick={() => !o.disabled && choose(o)}
                    >
                      <span>{o.label}</span>
                      <svg
                        className="dd-check"
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        aria-hidden="true"
                      >
                        <path d="M3 8.5l3.2 3L13 4.5" />
                      </svg>
                    </li>
                  );
                })
              ) : (
                <li className="dd-none" role="presentation">
                  Sin coincidencias
                </li>
              )}
            </ul>
          </div>,
          document.body,
        )}
    </div>
  );
}
