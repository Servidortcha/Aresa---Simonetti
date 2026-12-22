"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, X, ChevronDown } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import AvisoOffline from "./AvisoOffline";
import { useSinConexion } from "../lib/offline/useSinConexion";

const GROUPS = [
  {
    label: "General",
    items: [{ href: "/panel", label: "Panel", roles: ["admin", "subadmin"] }],
  },
  {
    label: "Movimiento",
    items: [
      { href: "/ingreso-egreso", label: "Ingreso / Egreso", roles: ["admin", "taller_stock", "operario", "subadmin"] },
      { href: "/stock", label: "Stock", roles: ["admin", "taller_stock", "subadmin"] },
      { href: "/movimientos", label: "Movimientos", roles: ["admin", "subadmin"] },
      { href: "/stock-panol", label: "Stock Pañol", roles: ["admin", "subadmin"] },
      { href: "/conteo-stock", label: "Conteo de stock", roles: ["admin", "taller_stock", "subadmin"] },
    ],
  },
  {
    label: "Acopio",
    items: [
      { href: "/cajas-acopio", label: "Cajas de Acopio", roles: ["admin", "encargado", "subadmin"] },
    ],
  },
  {
    label: "Producción",
    items: [
      { href: "/trabajos", label: "Trabajos", roles: ["admin", "taller_stock", "subadmin"] },
      { href: "/taller", label: "Taller", roles: ["admin", "subadmin"] },
      { href: "/fabricacion", label: "Fabricación", roles: ["admin", "subadmin"] },
      { href: "/partes-diarios", label: "Partes diarios", roles: ["admin", "encargado", "supervision", "subadmin"] },
      { href: "/partes-taller", label: "Partes de Taller", roles: ["admin", "subadmin", "supervision"] },
      { href: "/horas-quincenales", label: "Horas", roles: ["admin", "encargado", "supervision", "subadmin"] },
      { href: "/grua", label: "Grúa", roles: ["admin", "grua", "subadmin"] },
    ],
  },
  {
    label: "Comercial",
    items: [
      { href: "/precios", label: "Precios", roles: ["admin", "subadmin"] },
      { href: "/remitos", label: "Remitos", roles: ["admin", "subadmin", "compras"] },
      { href: "/ordenes-compra", label: "Órdenes de compra", roles: ["admin", "subadmin", "compras"] },
      { href: "/pagos", label: "Facturas y pagos", roles: ["admin", "subadmin", "compras"] },
      { href: "/cobranzas", label: "Cobranzas y vencimientos", roles: ["admin", "subadmin"] },
    ],
  },
  {
    label: "Herramientas",
    items: [
      { href: "/nesting", label: "Nesting", roles: ["admin", "taller_stock", "subadmin"] },
      { href: "/inglete", label: "Inglete", roles: ["admin", "taller_stock", "operario", "encargado", "subadmin"] },
    ],
  },
  {
    label: "Organización",
    items: [
      { href: "/organigrama", label: "Organigrama", roles: ["admin", "subadmin"] },
      { href: "/admin/usuarios", label: "Usuarios", roles: ["admin"] },
      { href: "/bitacora", label: "Bitácora", roles: ["admin", "subadmin"] },
    ],
  },
  {
    label: "RRHH",
    items: [
      { href: "/rrhh/empleados", label: "Empleados", roles: ["admin"] },
      { href: "/rrhh/conceptos", label: "Conceptos", roles: ["admin"] },
      { href: "/rrhh/liquidacion", label: "Liquidación", roles: ["admin"] },
    ],
  },
];
function AresaMark() {
  return (
    <svg width="12" height="12" viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="40" width="10" height="26" fill="#14C3B0" />
      <rect x="21" y="28" width="10" height="38" fill="#2E6F9E" />
      <rect x="36" y="14" width="10" height="52" fill="#8FA0AC" />
      <rect x="51" y="34" width="10" height="32" fill="#2E6F9E" />
    </svg>
  );
}

export default function Nav({ userEmail, rol }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [gruposCerrados, setGruposCerrados] = useState(() => new Set());
  const sinConexion = useSinConexion();

  const visibleGroups = GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((t) => t.roles.includes(rol)),
  })).filter((g) => g.items.length > 0);

  function toggleGrupo(label) {
    setGruposCerrados((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <>
      {/* Barra superior delgada, siempre visible (sticky), con el aviso de conexión debajo */}
      <div className="sticky top-0 z-30 shadow-[0_2px_10px_rgba(0,0,0,0.22)]">
        <div className="bg-ink text-paper px-4 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={() => setOpen(true)} className="text-[#B8B2A2] hover:text-paper transition-colors" aria-label="Abrir menú">
              <Menu size={18} />
            </button>
            <div className="flex items-center gap-1.5">
              <AresaMark />
              <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600 }} className="text-[13px] tracking-wide">Aresa</span>
            </div>
            {sinConexion && (
              <span
                className="inline-flex items-center gap-1 bg-[#F4791E] text-white text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-[3px] rounded-sm animate-pulse shrink-0"
                title="Sin conexión: lo que guardes queda en este dispositivo y se sube solo cuando vuelva la red"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
                Sin conexión
              </span>
            )}
          </div>
          <button onClick={handleLogout} className="text-[#6A6F76] hover:text-paper transition-colors" title="Cerrar sesión">
            <LogOut size={16} />
          </button>
        </div>
        <AvisoOffline />
      </div>

      {/* Fondo oscuro detrás del menú, solo cuando está abierto */}
      <div
        className={`fixed inset-0 bg-black/40 z-40 transition-opacity duration-200 ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
        onClick={() => setOpen(false)}
      />

      {/* Menú desplegable */}
      <div
        className={`fixed top-0 left-0 h-full w-60 max-w-[78vw] bg-ink text-paper z-50 flex flex-col px-4 py-4 transition-transform duration-200 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between mb-5 px-1">
          <div className="flex items-center gap-1.5">
            <AresaMark />
            <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600 }} className="text-sm tracking-wide">Aresa</span>
          </div>
          <button onClick={() => setOpen(false)} className="text-[#6A6F76] hover:text-paper transition-colors" aria-label="Cerrar menú">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col flex-1 overflow-y-auto [scrollbar-width:thin]">
          {visibleGroups.map((g) => (
            <div key={g.label} className="mb-2">
              <button
                onClick={() => toggleGrupo(g.label)}
                className="group w-full flex items-center justify-between gap-2 px-1 pb-1.5"
                aria-expanded={!gruposCerrados.has(g.label)}
              >
                <span className="text-[9px] uppercase tracking-[0.16em] text-[#5C625B] group-hover:text-[#8A8578] transition-colors">
                  {g.label}
                </span>
                <ChevronDown
                  size={12}
                  className={`text-[#4E544E] group-hover:text-[#8A8578] transition-all duration-150 shrink-0 ${
                    gruposCerrados.has(g.label) ? "-rotate-90" : ""
                  }`}
                />
              </button>
              {!gruposCerrados.has(g.label) && (
                <div className="flex flex-col">
                  {g.items.map((t) => {
                    const activo = pathname === t.href;
                    return (
                      <Link
                        key={t.href}
                        href={t.href}
                        onClick={() => setOpen(false)}
                        className={`relative pl-3 pr-2 py-[7px] text-[13px] leading-tight border-l-2 transition-colors ${
                          activo
                            ? "border-[#F4791E] text-paper bg-white/[0.05]"
                            : "border-transparent text-[#A8AD9F] hover:text-paper hover:bg-white/[0.03]"
                        }`}
                      >
                        {t.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-1.5 pt-3 mt-1 border-t border-white/[0.06]">
          {userEmail && <span className="px-1 text-[11px] text-[#6A6F76] truncate">{userEmail}</span>}
          <button onClick={handleLogout} className="flex items-center gap-1.5 px-1 py-1 text-[13px] text-[#8A8578] hover:text-paper transition-colors">
            <LogOut size={14} /> Cerrar sesión
          </button>
          <div className="flex items-center gap-1.5 text-[9px] text-[#4E544E] px-1 pt-0.5">
            <AresaMark />
            <span>Powered by Aresa</span>
          </div>
        </div>
      </div>
    </>
  );
}
