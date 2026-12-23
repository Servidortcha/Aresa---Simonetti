"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { useAuth } from "../../../lib/AuthContext";
import { History, Search, ChevronDown, ChevronRight } from "lucide-react";

const TABLAS = {
  partes_diarios: "Partes diarios",
  partes_taller: "Partes de taller",
  movimientos: "Movimientos de stock",
  insumos: "Insumos",
  precios_materiales: "Precios de materiales",
  facturas_proveedor: "Facturas (proveedores)",
  pagos_factura: "Pagos (proveedores)",
  facturas_cliente: "Facturas (clientes)",
  cobros_cliente: "Cobros (clientes)",
  remitos: "Remitos",
  horas_quincenales: "Horas quincenales",
  ordenes_compra: "Órdenes de compra",
  fabricaciones: "Fabricaciones",
  conteos_stock: "Conteos de stock",
};

const ACCIONES = {
  alta: { label: "Alta", bg: "#EAF0E4", color: "#3D5A2E" },
  modificacion: { label: "Modificación", bg: "#EAF0F5", color: "#2E6F9E" },
  baja: { label: "Baja", bg: "#F7E4E0", color: "#A43A24" },
};

const inputCls =
  "w-full px-3 py-2 bg-white border border-line rounded-sm text-sm text-ink focus:outline-none focus:ring-2 focus:ring-green focus:border-transparent";

function fmtValor(v) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "object") {
    const s = JSON.stringify(v);
    return s.length > 150 ? s.slice(0, 150) + "…" : s;
  }
  const s = String(v);
  return s.length > 150 ? s.slice(0, 150) + "…" : s;
}

function nombreUsuario(email) {
  return (email || "").replace("@simonetti.local", "") || "—";
}

// Campos de sistema que no aportan a la lectura.
const RUIDO = new Set(["id", "created_at", "updated_at"]);

function filtrarEntradas(pares) {
  return pares.filter(([k]) => !RUIDO.has(k));
}

function Detalle({ detalle }) {
  if (!detalle) return <p className="text-xs text-[#8A8578]">Sin detalle.</p>;

  if (detalle.cambios) {
    const entradas = filtrarEntradas(Object.entries(detalle.cambios));
    if (!entradas.length) return <p className="text-xs text-[#8A8578]">Sin cambios.</p>;
    return (
      <ul className="space-y-1">
        {entradas.map(([campo, v]) => (
          <li key={campo} className="text-xs leading-relaxed">
            <span className="font-medium text-ink">{campo}:</span>{" "}
            <span className="text-[#A43A24]">{fmtValor(v?.antes)}</span>
            <span className="text-[#8A8578]"> → </span>
            <span className="text-[#3D5A2E]">{fmtValor(v?.nuevo)}</span>
          </li>
        ))}
      </ul>
    );
  }

  const fila = detalle.nuevo || detalle.antes;
  if (!fila) return <p className="text-xs text-[#8A8578]">Sin detalle.</p>;
  const entradas = filtrarEntradas(Object.entries(fila)).filter(([, v]) => v !== null && v !== "");
  return (
    <ul className="space-y-1">
      {entradas.map(([campo, v]) => (
        <li key={campo} className="text-xs leading-relaxed">
          <span className="font-medium text-ink">{campo}:</span> {fmtValor(v)}
        </li>
      ))}
    </ul>
  );
}

export default function BitacoraPage() {
  const { rol } = useAuth();
  const router = useRouter();
  const esGestion = rol === "admin" || rol === "subadmin";

  const [tabla, setTabla] = useState("");
  const [busca, setBusca] = useState("");
  const [consulta, setConsulta] = useState("");
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [abierto, setAbierto] = useState(null);

  useEffect(() => {
    if (rol && !esGestion) router.replace("/sin-acceso");
  }, [rol, esGestion, router]);

  useEffect(() => {
    if (!esGestion) return;
    let activo = true;
    (async () => {
      setCargando(true);
      setError(null);
      let q = supabase
        .from("bitacora_cambios")
        .select("*")
        .order("fecha", { ascending: false })
        .limit(200);
      if (tabla) q = q.eq("tabla", tabla);
      const limpio = consulta.replace(/[(),%]/g, " ").trim();
      if (limpio) {
        q = q.or(
          `resumen.ilike.%${limpio}%,usuario_email.ilike.%${limpio}%,tabla.ilike.%${limpio}%`
        );
      }
      const { data, error: err } = await q;
      if (!activo) return;
      if (err) setError(err.message);
      else setFilas(data || []);
      setCargando(false);
    })();
    return () => {
      activo = false;
    };
  }, [esGestion, tabla, consulta]);

  if (!esGestion) return null;

  return (
    <>
      <div className="flex items-center gap-2 mb-6">
        <History size={20} color="#F4791E" />
        <h1 className="font-display text-3xl font-semibold">Bitácora de cambios</h1>
      </div>
      <p className="text-sm text-[#6B6558] mb-5 max-w-2xl">
        Quién dio de alta, modificó o borró registros en partes, movimientos, precios, facturas y
        demás tablas sensibles. Solo lectura: nadie puede editar ni borrar estos registros.
      </p>

      {/* Filtros */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setConsulta(busca);
        }}
        className="flex flex-col sm:flex-row gap-2 mb-5"
      >
        <select value={tabla} onChange={(e) => setTabla(e.target.value)} className={inputCls + " sm:w-64"}>
          <option value="">Todas las tablas</option>
          {Object.entries(TABLAS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <div className="flex gap-2 flex-1">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por usuario, tabla o descripción…"
            className={inputCls + " flex-1"}
          />
          <button
            type="submit"
            className="px-4 py-2 bg-ink text-paper text-sm rounded-sm inline-flex items-center gap-1.5 hover:opacity-90"
          >
            <Search size={14} /> Buscar
          </button>
        </div>
      </form>

      {error && <p className="text-sm text-red mb-4">Error: {error}</p>}

      {cargando ? (
        <p className="text-sm text-[#8A8578]">Cargando…</p>
      ) : filas.length === 0 ? (
        <p className="text-sm text-[#8A8578]">No hay registros para mostrar.</p>
      ) : (
        <div className="bg-white border border-line rounded-sm divide-y divide-line">
          {filas.map((f) => {
            const acc = ACCIONES[f.accion] || ACCIONES.modificacion;
            const estaAbierto = abierto === f.id;
            return (
              <div key={f.id}>
                <button
                  onClick={() => setAbierto(estaAbierto ? null : f.id)}
                  className="w-full text-left px-3 sm:px-4 py-2.5 flex items-center gap-2 sm:gap-3 hover:bg-[#FAF9F5]"
                >
                  <span className="text-[#8A8578] shrink-0">
                    {estaAbierto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </span>
                  <span className="text-xs text-[#6B6558] whitespace-nowrap w-[92px] shrink-0">
                    {new Date(f.fecha).toLocaleString("es-AR", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span
                    className="text-[10px] font-medium px-1.5 py-0.5 rounded-sm whitespace-nowrap shrink-0"
                    style={{ backgroundColor: acc.bg, color: acc.color }}
                  >
                    {acc.label}
                  </span>
                  <span className="text-xs text-[#6B6558] whitespace-nowrap hidden sm:inline w-[150px] shrink-0 truncate">
                    {TABLAS[f.tabla] || f.tabla}
                  </span>
                  <span className="text-xs font-medium text-[#3B5166] whitespace-nowrap hidden md:inline w-[110px] shrink-0 truncate">
                    {nombreUsuario(f.usuario_email)}
                  </span>
                  <span className="text-sm text-ink truncate flex-1">{f.resumen || "—"}</span>
                </button>
                {estaAbierto && (
                  <div className="px-3 sm:px-4 pb-3 pl-11 sm:pl-14 bg-[#FAF9F5]">
                    <p className="text-[10px] uppercase tracking-wide text-[#8A8578] mb-1.5">
                      {TABLAS[f.tabla] || f.tabla} · registro #{f.registro_id || "—"} ·{" "}
                      {nombreUsuario(f.usuario_email)}
                    </p>
                    <Detalle detalle={f.detalle} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!cargando && filas.length === 200 && (
        <p className="text-xs text-[#8A8578] mt-3">Se muestran los últimos 200 cambios. Usá los filtros para acotar.</p>
      )}
    </>
  );
}
