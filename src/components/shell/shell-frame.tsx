"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "@/app/(auth)/ingresar/actions";
import { BrandMark } from "@/components/ui/brand";
import { Icon } from "./icons";
import type { NavItem } from "./nav";

export type ShellUser = { fullName: string; roleLabel: string; initials: string; license: string | null };
export type EnvInfo = { title: string; detail: string } | null;

// Sección del menú que corresponde a la ruta (maqueta navSection: la ficha de ingreso de un paciente
// pertenece a «Ingreso»; internación y egreso, a «Hospitalización y epicrisis»).
function activeHref(pathname: string): string {
  const patient = /^\/pacientes\/[^/]+\/([^/]+)/.exec(pathname);
  if (patient) return patient[1] === "ingreso" ? "/ingresos" : "/hospitalizacion";
  return "/" + (pathname.split("/")[1] ?? "");
}

export function ShellFrame({
  groups,
  user,
  env,
  children,
}: {
  groups: { label: string; items: NavItem[] }[];
  user: ShellUser;
  env: EnvInfo;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="app-shell">
      {/* Cajón en pantallas chicas: mismo mecanismo que la maqueta (.rail.open + .drawer-scrim). */}
      <div className="drawer-scrim" hidden={!open} aria-hidden="true" onClick={() => setOpen(false)} />
      <aside className={`rail${open ? " open" : ""}`} id="rail" aria-label="Navegación principal">
        <div className="rail-header">
          <Link href="/inicio" className="flex items-center gap-[11px]" aria-label="NeoSalud, ir a Inicio">
            <BrandMark />
            <span className="brand-copy">
              <span className="brand-name">NeoSalud</span>
              <span className="brand-sub">Neonatología</span>
            </span>
          </Link>
          <button
            className="icon-btn mobile-only"
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setOpen(false)}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <nav className="rail-nav" aria-label="Secciones del sistema">
          {groups.map((g) => (
            <div className="nav-group" key={g.label}>
              <span className="nav-group-label">{g.label}</span>
              {g.items.map((it) => {
                const active = activeHref(pathname) === it.href;
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    className="nav-item"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                  >
                    <span className="nav-item-main">
                      <Icon name={it.icon} />
                      <span>{it.label}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        {env && (
          <div className="rail-footer">
            <div className="env-pill">
              <span className="env-dot" aria-hidden="true" />
              <div>
                <strong>{env.title}</strong>
                <span>{env.detail}</span>
              </div>
            </div>
          </div>
        )}
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="flex min-w-0 items-center gap-3">
            <button
              className="icon-btn mobile-only"
              type="button"
              aria-label="Abrir menú"
              aria-controls="rail"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              <Icon name="menu" size={20} />
            </button>
          </div>
          <details className="relative">
            <summary className="role-trigger" aria-label={`Menú de ${user.fullName}`}>
              <span className="role-avatar" aria-hidden="true">
                {user.initials}
              </span>
              <span className="hidden flex-col leading-tight sm:flex">
                <span className="text-sm font-semibold text-navy">{user.fullName}</span>
                <span className="text-xs text-muted">{user.roleLabel}</span>
              </span>
              <Icon name="chevron" size={15} />
            </summary>
            <div className="panel absolute right-0 z-40 mt-2 w-64 p-2">
              <div className="px-3 py-2 text-sm">
                <p className="font-semibold text-navy">{user.fullName}</p>
                <p className="text-muted">
                  {user.roleLabel}
                  {user.license && <span className="mono"> · {user.license}</span>}
                </p>
              </div>
              <Link
                href="/cuenta"
                className="nav-item"
                onClick={(e) => {
                  const menu = e.currentTarget.closest("details");
                  if (menu) menu.open = false;
                }}
              >
                <Icon name="shield" />
                Mi cuenta y sesiones
              </Link>
              <form action={logoutAction}>
                <button type="submit" className="nav-item cursor-pointer">
                  <Icon name="close" />
                  Salir
                </button>
              </form>
            </div>
          </details>
        </header>
        {env?.title.startsWith("Preproducción") && (
          <div
            className="alert alert-warn rounded-none border-x-0 border-t-0 text-center font-semibold"
            role="note"
          >
            PREPRODUCCIÓN · DATOS FICTICIOS
          </div>
        )}
        <main className="main-canvas" id="main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
