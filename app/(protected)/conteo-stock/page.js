"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { useAuth } from "../../../lib/AuthContext";
import {
  ClipboardList,
  Search,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  PackageCheck,
  History,
  Loader2,
} from "lucide-react";

const inputCls =
  "w-full px-3 py-2 bg-white border border-line rounded-sm text-sm text-ink focus:outline-none focus:ring-2 focus:ring-green focus:border-transparent";

function fechaHoy() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function nombreUsuario(email) {
  return (email || "").replace("@simonetti.local", "") || "—";
}

function etiquetaInsumo(i) {
  const categoria = [i.categoria, i.talle ? `Talle ${i.talle}` : null].filter(Boolean).join(" · ");
  return categoria ? `${categoria} — ${i.nombre}` : i.nombre;
}

const ESTADOS_CONTEO = {
  en_curso: { label: "Pendiente", bg: "#FBEFE6", color: "#B25A1E" },
  aplicado: { label: "Aplicado", bg: "#EAF0E4", color: "#3D5A2E" },
  descartado: { label: "Descartado", bg: "#EFECE4", color: "#6B6558" },
};

export default function ConteoStockPage() {
  const { rol, session } = useAuth();
  const router = useRouter();
  const esGestion = rol === "admin" || rol === "subadmin";
  const esAdmin = rol === "admin";
  const puedeCargar = esGestion || rol === "taller_stock";

  const [deposito, setDeposito] = useState("Principal");
  const [insumos, setInsumos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [cantidades, setCantidades] = useState({});
  const [busca, setBusca] = useState("");
  const [paso, setPaso] = useState("contar");
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [error, setError] = useState(null);
  const [historial, setHistorial] = useState([]);

  const depositos = esGestion ? ["Principal", "Pañol"] : ["Principal"];

  useEffect(() => {
    if (rol && !puedeCargar) router.replace("/sin-acceso");
  }, [rol, puedeCargar, router]);

  async function cargarInsumos() {
    setCargando(true);
    const { data } = await supabase
      .from("insumos")
      .select("id, nombre, categoria, talle, unidad, stock")
      .eq("deposito", deposito)
      .eq("activo", true)
      .order("nombre");
    setInsumos(data || []);
    setCantidades({});
    setPaso("contar");
    setBusca("");
    setCargando(false);
  }

  async function cargarHistorial() {
    const { data } = await supabase
      .from("conteos_stock")
      .select("*")
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(12);
    setHistorial(data || []);
  }

  useEffect(() => {
    if (!puedeCargar) return;
    cargarInsumos();
    cargarHistorial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deposito, rol]);

  const visibles = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return insumos;
    return insumos.filter(
      (i) =>
        (i.nombre || "").toLowerCase().includes(t) ||
        (i.categoria || "").toLowerCase().includes(t)
    );
  }, [insumos, busca]);

  const contadas = useMemo(
    () =>
      Object.entries(cantidades)
        .map(([id, v]) => ({ insumo: insumos.find((i) => i.id === Number(id)), contado: v }))
        .filter((x) => x.insumo && String(x.contado).trim() !== ""),
    [cantidades, insumos]
  );

  const diferencias = useMemo(
    () => contadas.filter((x) => Number(x.contado) !== Number(x.insumo.stock)),
    [contadas]
  );
  const iguales = contadas.length - diferencias.length;

  async function guardar(aplicar) {
    setError(null);
    setMensaje(null);
    if (!contadas.length) {
      setError("Contá al menos un insumo antes de guardar.");
      return;
    }
    const invalido = contadas.find(
      (x) => Number.isNaN(Number(x.contado)) || Number(x.contado) < 0
    );
    if (invalido) {
      setError(`"${invalido.insumo.nombre}": la cantidad contada no es un número válido.`);
      return;
    }

    setEnviando(true);
    try {
      const email = session?.user?.email || null;
      const { data: conteo, error: e1 } = await supabase
        .from("conteos_stock")
        .insert({
          fecha: fechaHoy(),
          deposito,
          usuario_email: email,
          total_contados: contadas.length,
          total_diferencias: diferencias.length,
        })
        .select("id")
        .single();
      if (e1) throw new Error(e1.message);

      const items = contadas.map((x) => ({
        conteo_id: conteo.id,
        insumo_id: x.insumo.id,
        nombre: x.insumo.nombre,
        unidad: x.insumo.unidad,
        stock_sistema: Number(x.insumo.stock) || 0,
        cantidad_contada: Number(x.contado),
      }));
      const { error: e2 } = await supabase.from("conteos_stock_items").insert(items);
      if (e2) throw new Error(e2.message);

      if (aplicar) {
        const { data: res, error: e3 } = await supabase.rpc("aplicar_conteo_stock", {
          p_conteo_id: conteo.id,
          p_usuario_email: email,
        });
        if (e3) throw new Error(e3.message);
        const r = res?.[0];
        if (!r?.ok) throw new Error(r?.mensaje || "No se pudo aplicar el conteo.");
        setMensaje({ tipo: "ok", texto: r.mensaje });
        await cargarInsumos();
      } else {
        setMensaje({
          tipo: "ok",
          texto: "Conteo guardado. El administrador puede aplicar los ajustes desde el historial.",
        });
        setCantidades({});
        setPaso("contar");
      }
      cargarHistorial();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setEnviando(false);
    }
  }

  async function aplicarGuardado(conteo) {
    setError(null);
    setMensaje(null);
    setEnviando(true);
    try {
      const { data: res, error: err } = await supabase.rpc("aplicar_conteo_stock", {
        p_conteo_id: conteo.id,
        p_usuario_email: session?.user?.email || null,
      });
      if (err) throw new Error(err.message);
      const r = res?.[0];
      if (!r?.ok) throw new Error(r?.mensaje || "No se pudo aplicar el conteo.");
      setMensaje({ tipo: "ok", texto: r.mensaje });
      cargarInsumos();
      cargarHistorial();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setEnviando(false);
    }
  }

  if (!puedeCargar) return null;

  return (
    <>
      <div className="flex items-center gap-2 mb-6">
        <ClipboardList size={20} color="#F4791E" />
        <h1 className="font-display text-3xl font-semibold">Conteo de stock</h1>
      </div>
      <p className="text-sm text-[#6B6558] mb-5 max-w-2xl">
        Contá el stock físico desde el celular, comparalo con el sistema y aplicá los ajustes. Cada
        diferencia queda registrada como movimiento de tipo «ajuste» en el historial.
      </p>

      {mensaje && (
        <div className="flex items-center gap-2 bg-[#EAF0E4] border border-[#B9CBA9] text-[#3D5A2E] text-sm px-4 py-3 rounded-sm mb-5 max-w-2xl">
          <CheckCircle2 size={16} className="shrink-0" /> {mensaje.texto}
        </div>
      )}
      {error && <p className="text-sm text-red mb-4">Error: {error}</p>}

      {/* Depósito */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs uppercase tracking-wide text-[#6B6558]">Depósito</span>
        <div className="flex gap-2">
          {depositos.map((d) => (
            <button
              key={d}
              onClick={() => setDeposito(d)}
              className="px-3 py-1.5 rounded-sm text-sm font-medium border transition-colors"
              style={{
                backgroundColor: deposito === d ? "#4B7355" : "white",
                color: deposito === d ? "white" : "#1C1F1C",
                borderColor: deposito === d ? "transparent" : "#D8D2C4",
              }}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {paso === "contar" ? (
        <div className="bg-white border border-line rounded-sm p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between mb-3">
            <h2 className="font-display text-lg font-semibold">
              Insumos en {deposito}{" "}
              <span className="text-sm font-normal text-[#8A8578]">({insumos.length})</span>
            </h2>
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8A8578]" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar insumo…"
                className={inputCls + " pl-8 sm:w-64"}
              />
            </div>
          </div>

          {cargando ? (
            <p className="text-sm text-[#8A8578] py-6">Cargando insumos…</p>
          ) : visibles.length === 0 ? (
            <p className="text-sm text-[#8A8578] py-6">No hay insumos para mostrar.</p>
          ) : (
            <div className="max-h-[55vh] overflow-y-auto divide-y divide-line">
              {visibles.map((i) => (
                <div key={i.id} className="flex items-center gap-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-ink truncate">{etiquetaInsumo(i)}</p>
                    <p className="text-xs text-[#8A8578]">
                      En sistema: <span className="font-medium">{Number(i.stock) || 0}</span>{" "}
                      {i.unidad || ""}
                    </p>
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={cantidades[i.id] ?? ""}
                    onChange={(e) =>
                      setCantidades((prev) => ({ ...prev, [i.id]: e.target.value }))
                    }
                    placeholder="Contado"
                    className="w-28 px-2 py-1.5 bg-white border border-line rounded-sm text-sm text-ink text-right focus:outline-none focus:ring-2 focus:ring-green"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-line">
            <p className="text-sm text-[#6B6558]">
              <span className="font-semibold text-ink">{contadas.length}</span> insumo(s) contado(s)
              {diferencias.length > 0 && (
                <>
                  {" · "}
                  <span className="text-[#C7522A] font-semibold">{diferencias.length}</span> con
                  diferencia
                </>
              )}
            </p>
            <button
              onClick={() => {
                setError(null);
                if (!contadas.length) {
                  setError("Contá al menos un insumo antes de revisar.");
                  return;
                }
                setPaso("revisar");
              }}
              className="px-4 py-2 bg-ink text-paper text-sm rounded-sm hover:opacity-90"
            >
              Revisar diferencias
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-line rounded-sm p-4 sm:p-5">
          <h2 className="font-display text-lg font-semibold mb-1">Revisar diferencias</h2>
          <p className="text-sm text-[#6B6558] mb-4">
            {contadas.length} insumo(s) contado(s) · {diferencias.length} con diferencia ·{" "}
            {iguales} sin diferencia
          </p>

          {diferencias.length === 0 ? (
            <div className="flex items-center gap-2 bg-[#EAF0E4] border border-[#B9CBA9] text-[#3D5A2E] text-sm px-4 py-3 rounded-sm mb-4">
              <CheckCircle2 size={16} /> Todo coincide con el sistema: no hay ajustes que aplicar.
            </div>
          ) : (
            <div className="overflow-x-auto mb-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wide text-[#8A8578] border-b border-line">
                    <th className="py-2 pr-3">Insumo</th>
                    <th className="py-2 pr-3 text-right">Sistema</th>
                    <th className="py-2 pr-3 text-right">Contado</th>
                    <th className="py-2 text-right">Diferencia</th>
                  </tr>
                </thead>
                <tbody>
                  {diferencias.map(({ insumo, contado }) => {
                    const delta = Number(contado) - Number(insumo.stock);
                    return (
                      <tr key={insumo.id} className="border-b border-line last:border-0">
                        <td className="py-2 pr-3">
                          <span className="text-ink">{etiquetaInsumo(insumo)}</span>{" "}
                          <span className="text-xs text-[#8A8578]">{insumo.unidad || ""}</span>
                        </td>
                        <td className="py-2 pr-3 text-right text-[#6B6558]">
                          {Number(insumo.stock) || 0}
                        </td>
                        <td className="py-2 pr-3 text-right font-medium">{Number(contado)}</td>
                        <td
                          className="py-2 text-right font-semibold"
                          style={{ color: delta > 0 ? "#3D5A2E" : "#A43A24" }}
                        >
                          {delta > 0 ? "+" : ""}
                          {delta}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPaso("contar")}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-line rounded-sm text-sm hover:bg-[#FAF9F5]"
            >
              <ArrowLeft size={14} /> Volver a contar
            </button>
            <button
              onClick={() => guardar(false)}
              disabled={enviando}
              className="px-4 py-2 border border-line rounded-sm text-sm hover:bg-[#FAF9F5] disabled:opacity-60"
            >
              {enviando ? "Guardando…" : "Guardar conteo"}
            </button>
            {esAdmin && (
              <button
                onClick={() => guardar(true)}
                disabled={enviando}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-green text-white text-sm rounded-sm hover:opacity-90 disabled:opacity-60"
              >
                {enviando ? <Loader2 size={14} className="animate-spin" /> : <PackageCheck size={14} />}
                Aplicar ajustes al stock
              </button>
            )}
          </div>
          {!esAdmin && (
            <p className="text-xs text-[#8A8578] mt-2">
              Guardá el conteo: los ajustes los aplica el administrador.
            </p>
          )}
        </div>
      )}

      {/* Historial */}
      <div className="mt-8">
        <h2 className="font-display text-lg font-semibold flex items-center gap-2 mb-3">
          <History size={16} color="#F4791E" /> Conteos anteriores
        </h2>
        {historial.length === 0 ? (
          <p className="text-sm text-[#8A8578]">Todavía no hay conteos guardados.</p>
        ) : (
          <div className="bg-white border border-line rounded-sm divide-y divide-line">
            {historial.map((c) => {
              const est = ESTADOS_CONTEO[c.estado] || ESTADOS_CONTEO.en_curso;
              return (
                <div key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 sm:px-4 py-2.5 text-sm">
                  <span className="text-[#6B6558] whitespace-nowrap w-[80px]">
                    {String(c.fecha).slice(8, 10)}/{String(c.fecha).slice(5, 7)}/{String(c.fecha).slice(0, 4)}
                  </span>
                  <span className="font-medium w-[80px]">{c.deposito}</span>
                  <span
                    className="text-[10px] font-medium px-1.5 py-0.5 rounded-sm"
                    style={{ backgroundColor: est.bg, color: est.color }}
                  >
                    {est.label}
                  </span>
                  <span className="text-xs text-[#8A8578]">
                    {c.total_contados} contados · {c.total_diferencias} ajustes
                  </span>
                  <span className="text-xs text-[#8A8578] flex-1 truncate">
                    {nombreUsuario(c.usuario_email)}
                    {c.aplicado_por && c.aplicado_por !== c.usuario_email
                      ? ` → aplicado por ${nombreUsuario(c.aplicado_por)}`
                      : ""}
                  </span>
                  {c.estado === "en_curso" && esAdmin && (
                    <button
                      onClick={() => aplicarGuardado(c)}
                      disabled={enviando}
                      className="text-xs font-medium text-[#3D5A2E] underline hover:no-underline disabled:opacity-60"
                    >
                      {enviando ? "Aplicando…" : "Aplicar ajustes"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
