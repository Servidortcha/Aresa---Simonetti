"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { useAuth } from "../../../lib/AuthContext";
import { Wrench, Download, Printer, Paperclip, Pencil, FileText, X, CheckCircle2, Clock } from "lucide-react";
import { DocPrint, DocGrid, DocTabla, DocFila, DocNota } from "../../../components/DocPrint";
import DxfViewer from "../../../components/DxfViewer";

const TIPOS = ["Corte Láser", "Tornería"];
const emptyForm = {
  tipo: TIPOS[0],
  cliente: "",
  descripcion: "",
  cantidad: "",
  duracion_minutos: "",
  duracion_horas: "",
  material: "",
  largo_mm: "",
  ancho_mm: "",
  confirmado: true,
  fabricacion_id: "",
};

const inputCls = "w-full px-3 py-2 bg-white border border-line rounded-sm text-sm text-ink focus:outline-none focus:ring-2 focus:ring-green focus:border-transparent";

function Field({ label, children }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs uppercase tracking-wide text-[#6B6558] mb-1">{label}</span>
      {children}
    </label>
  );
}

function calcularM2(largo, ancho, cantidad) {
  const l = Number(largo);
  const a = Number(ancho);
  const c = Number(cantidad) || 1;
  if (!l || !a) return null;
  return (l * a * c) / 1_000_000;
}

function numV(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function areaDeArchivo(a, gLargo, gAncho) {
  const q = numV(a?.cantidad);
  if (!q) return 0;
  const l = numV(a?.largo_mm) || numV(gLargo);
  const w = numV(a?.ancho_mm) || numV(gAncho);
  if (!l || !w) return 0;
  return (l * w * q) / 1_000_000;
}

function normalizarArchivo(a) {
  if (!a) return null;
  return {
    name: a.name || "archivo.dxf",
    url: a.url || "",
    cantidad: a.cantidad != null && a.cantidad !== "" ? String(a.cantidad) : "",
    largo_mm: a.largo_mm != null && a.largo_mm !== "" ? String(a.largo_mm) : "",
    ancho_mm: a.ancho_mm != null && a.ancho_mm !== "" ? String(a.ancho_mm) : "",
  };
}

function detalleCortes(t) {
  const arr = archivosDe(t);
  return arr
    .map((a) => {
      const q = numV(a?.cantidad);
      const l = numV(a?.largo_mm);
      const w = numV(a?.ancho_mm);
      const area = q && l && w ? (l * w * q) / 1_000_000 : null;
      return { nombre: a?.name || "DXF", cantidad: q || null, largo: l || null, ancho: w || null, area };
    })
    .filter((d) => d.cantidad || d.nombre);
}

function nro(n) {
  return n != null ? "T-" + String(n).padStart(4, "0") : null;
}

function archivosDe(t) {
  const a = t?.archivo_dxf;
  if (Array.isArray(a)) return a;
  return a ? [a] : [];
}

export default function TrabajosPage() {
  const { rol, session } = useAuth();
  const router = useRouter();
  const puedeAcceder = rol === "admin" || rol === "taller_stock" || rol === "subadmin";

  const [trabajos, setTrabajos] = useState([]);
  const [obras, setObras] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [archivosSeleccionados, setArchivosSeleccionados] = useState([]);
  const [archivosActuales, setArchivosActuales] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [filtroTipo, setFiltroTipo] = useState("Todos");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [porPagina, setPorPagina] = useState(10);
  const [pagina, setPagina] = useState(1);
  const [totalTrabajos, setTotalTrabajos] = useState(0);
  const [tarjeta, setTarjeta] = useState(null);
  const [archivosAbiertos, setArchivosAbiertos] = useState(null);
  const [guardandoEstado, setGuardandoEstado] = useState(null);

  // Marca un trabajo como realizado/pendiente sin abrir el formulario.
  async function alternarConfirmado(t) {
    if (guardandoEstado) return;
    const nuevo = !t.confirmado;
    setGuardandoEstado(t.id);
    setError(null);
    setTrabajos((prev) => prev.map((x) => (x.id === t.id ? { ...x, confirmado: nuevo } : x)));

    const { error: err } = await supabase.from("trabajos").update({ confirmado: nuevo }).eq("id", t.id);

    if (err) {
      setTrabajos((prev) => prev.map((x) => (x.id === t.id ? { ...x, confirmado: t.confirmado } : x)));
      setError("No se pudo actualizar el estado: " + err.message);
    } else {
      setConfirmacion(nuevo ? "Trabajo marcado como realizado" : "Trabajo marcado como pendiente");
      setTimeout(() => setConfirmacion(null), 2500);
    }
    setGuardandoEstado(null);
  }

  const esLaser = form.tipo === "Corte Láser";
  const corteComputo = useMemo(() => {
    if (form.tipo !== "Corte Láser") return { total: null, piezas: 0, porArchivo: false, faltanMedidas: false };
    const actuales = (archivosActuales || []).map((a) => ({
      cantidad: a.cantidad,
      largo_mm: a.largo_mm || form.largo_mm,
      ancho_mm: a.ancho_mm || form.ancho_mm,
    }));
    const nuevos = (archivosSeleccionados || []).map((n) => ({
      cantidad: n.cantidad,
      largo_mm: n.largo_mm || form.largo_mm,
      ancho_mm: n.ancho_mm || form.ancho_mm,
    }));
    const todos = [...actuales, ...nuevos];
    const conCantidad = todos.filter((a) => numV(a.cantidad) > 0);
    if (conCantidad.length > 0) {
      const piezas = conCantidad.reduce((acc, a) => acc + numV(a.cantidad), 0);
      const total = conCantidad.reduce((acc, a) => acc + areaDeArchivo(a, form.largo_mm, form.ancho_mm), 0);
      const faltanMedidas = conCantidad.some((a) => !(numV(a.largo_mm) || numV(form.largo_mm)) || !(numV(a.ancho_mm) || numV(form.ancho_mm)));
      return { total: total > 0 ? total : 0, piezas, porArchivo: true, faltanMedidas };
    }
    return { total: calcularM2(form.largo_mm, form.ancho_mm, form.cantidad), piezas: numV(form.cantidad) || 0, porArchivo: false, faltanMedidas: false };
  }, [form.tipo, form.largo_mm, form.ancho_mm, form.cantidad, archivosActuales, archivosSeleccionados]);
  const m2Preview = corteComputo.total;

  const obraPorId = useMemo(() => {
    const map = {};
    obras.forEach((o) => (map[o.id] = o));
    return map;
  }, [obras]);

  // La paginación y los filtros se resuelven en Supabase: solo viaja la
  // página actual, no toda la tabla.
  const totalPaginas = Math.max(1, Math.ceil(totalTrabajos / porPagina));
  const paginaSegura = Math.min(Math.max(1, pagina), totalPaginas);
  const trabajosPagina = trabajos;

  function ControlesPaginacion() {
    return (
      <div className="flex items-center gap-3 flex-wrap mb-3">
        <label className="flex items-center gap-1.5 text-xs text-[#6B6558]">
          Mostrar
          <select
            value={porPagina}
            onChange={(e) => { setPorPagina(Number(e.target.value)); setPagina(1); }}
            className="bg-white border border-line rounded-sm px-2 py-1.5 text-sm text-ink"
          >
            {[5, 10, 20, 50].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <span className="text-xs text-[#8A8578]">
          Página {paginaSegura} de {totalPaginas} ({totalTrabajos} trabajo{totalTrabajos !== 1 ? "s" : ""})
        </span>
        <div className="flex gap-1 ml-auto">
          <button
            onClick={() => setPagina((p) => Math.max(1, p - 1))}
            disabled={paginaSegura <= 1}
            className="px-3 py-1.5 rounded-sm text-xs font-medium border border-line bg-white disabled:opacity-40"
          >
            ← Anterior
          </button>
          <button
            onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
            disabled={paginaSegura >= totalPaginas}
            className="px-3 py-1.5 rounded-sm text-xs font-medium border border-line bg-white disabled:opacity-40"
          >
            Siguiente →
          </button>
        </div>
      </div>
    );
  }

  function consultaFiltrada() {
    let q = supabase.from("trabajos").select("*", { count: "exact" }).order("fecha", { ascending: false });
    if (filtroTipo !== "Todos") q = q.eq("tipo", filtroTipo);
    if (filtroEstado !== "Todos") q = q.eq("confirmado", filtroEstado === "Realizados");
    return q;
  }

  async function cargar() {
    setLoading(true);
    const desde = (paginaSegura - 1) * porPagina;
    const [res, { data: obrasData, error: errObras }] = await Promise.all([
      consultaFiltrada().range(desde, desde + porPagina - 1),
      supabase.from("fabricaciones").select("id, nombre, cliente, estado").order("fecha_apertura", { ascending: false }),
    ]);
    if (res.error) setError(res.error.message);
    else {
      setTrabajos(res.data || []);
      setTotalTrabajos(res.count || 0);
    }
    if (errObras) setError(errObras.message);
    else setObras(obrasData || []);
    setLoading(false);
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paginaSegura, porPagina, filtroTipo, filtroEstado]);

  useEffect(() => {
    const canal = supabase
      .channel("trabajos-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "trabajos" }, () => {
        cargar();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paginaSegura, porPagina, filtroTipo, filtroEstado]);

  useEffect(() => {
    if (rol && !puedeAcceder) router.replace("/ingreso-egreso");
  }, [rol, puedeAcceder, router]);

  function abrirNuevo() {
    setEditingId(null);
    setForm(emptyForm);
    setArchivosSeleccionados([]);
    setArchivosActuales([]);
    setError(null);
  }

  function abrirEditar(t) {
    setEditingId(t.id);
    setForm({
      tipo: t.tipo,
      cliente: t.cliente || "",
      descripcion: t.descripcion || "",
      cantidad: t.cantidad != null ? String(t.cantidad) : "",
      duracion_minutos: t.duracion_minutos != null ? String(t.duracion_minutos) : "",
      duracion_horas: t.duracion_horas != null ? String(t.duracion_horas) : "",
      material: t.material || "",
      largo_mm: t.largo_mm != null ? String(t.largo_mm) : "",
      ancho_mm: t.ancho_mm != null ? String(t.ancho_mm) : "",
      confirmado: t.confirmado,
      fabricacion_id: t.fabricacion_id != null ? String(t.fabricacion_id) : "",
    });
    setArchivosSeleccionados([]);
    setArchivosActuales(archivosDe(t).map(normalizarArchivo).filter(Boolean));
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(e) {
    e.preventDefault();
    if (enviando) return;
    setError(null);
    setEnviando(true);

    // 1. Subir los archivos DXF nuevos y guardar cantidad/medidas por archivo.
    let archivo_dxf = editingId ? undefined : [];
    let cantidadPorArchivo = [];
    if (esLaser) {
      const actualesParaGuardar = (archivosActuales || []).map((a) => ({
        name: a.name,
        url: a.url,
        cantidad: a.cantidad !== "" && a.cantidad != null ? Number(a.cantidad) : null,
        largo_mm: a.largo_mm !== "" && a.largo_mm != null ? Number(a.largo_mm) : null,
        ancho_mm: a.ancho_mm !== "" && a.ancho_mm != null ? Number(a.ancho_mm) : null,
      }));
      const lista = [...actualesParaGuardar];
      for (const item of archivosSeleccionados) {
        const file = item.file || item;
        const nombreSeguro = file.name
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${Date.now()}-${nombreSeguro}`;
        const { error: uploadError } = await supabase.storage.from("trabajos-archivos").upload(path, file);
        if (uploadError) {
          setError("Error al subir el archivo: " + uploadError.message);
          setEnviando(false);
          return;
        }
        const { data: pub } = supabase.storage.from("trabajos-archivos").getPublicUrl(path);
        lista.push({
          name: file.name,
          url: pub.publicUrl,
          cantidad: item.cantidad !== "" && item.cantidad != null ? Number(item.cantidad) : null,
          largo_mm: item.largo_mm !== "" && item.largo_mm != null ? Number(item.largo_mm) : null,
          ancho_mm: item.ancho_mm !== "" && item.ancho_mm != null ? Number(item.ancho_mm) : null,
        });
      }
      archivo_dxf = lista;
      cantidadPorArchivo = lista.filter((a) => numV(a.cantidad) > 0);
    }

    let metros_cuadrados;
    let cantidadFinal;
    if (esLaser && cantidadPorArchivo.length > 0) {
      cantidadFinal = cantidadPorArchivo.reduce((acc, a) => acc + numV(a.cantidad), 0);
      const total = cantidadPorArchivo.reduce((acc, a) => acc + areaDeArchivo({
        cantidad: a.cantidad,
        largo_mm: a.largo_mm ?? form.largo_mm,
        ancho_mm: a.ancho_mm ?? form.ancho_mm,
      }, form.largo_mm, form.ancho_mm), 0);
      metros_cuadrados = total > 0 ? total : calcularM2(form.largo_mm, form.ancho_mm, cantidadFinal);
    } else {
      metros_cuadrados = esLaser ? calcularM2(form.largo_mm, form.ancho_mm, form.cantidad) : null;
      cantidadFinal = form.cantidad ? Number(form.cantidad) : null;
    }

    const payload = {
      tipo: form.tipo,
      cliente: form.cliente || null,
      descripcion: form.descripcion || null,
      cantidad: cantidadFinal,
      duracion_minutos: esLaser && form.duracion_minutos ? Number(form.duracion_minutos) : null,
      duracion_horas: !esLaser && form.duracion_horas ? Number(form.duracion_horas) : null,
      material: form.material || null,
      largo_mm: esLaser && form.largo_mm ? Number(form.largo_mm) : null,
      ancho_mm: esLaser && form.ancho_mm ? Number(form.ancho_mm) : null,
      metros_cuadrados,
      confirmado: form.confirmado,
      fabricacion_id: form.fabricacion_id ? Number(form.fabricacion_id) : null,
    };
    if (archivo_dxf !== undefined) payload.archivo_dxf = archivo_dxf;

    let error;
    if (editingId) {
      ({ error } = await supabase.from("trabajos").update(payload).eq("id", editingId));
    } else {
      payload.usuario_email = session?.user?.email || null;
      ({ error } = await supabase.from("trabajos").insert(payload));
    }

    setEnviando(false);
    if (error) {
      setError(error.message);
      return;
    }
    setForm(emptyForm);
    setEditingId(null);
    setArchivosSeleccionados([]);
    setArchivosActuales([]);
    setConfirmacion(editingId ? "Trabajo actualizado" : "Trabajo registrado");
    setTimeout(() => setConfirmacion(null), 3000);
    cargar();
  }

  function imprimirTarjeta(t) {
    setTarjeta(t);
    const tituloOriginal = document.title;
    const nombreCliente = (t.cliente || "sin-cliente").replace(/[^a-zA-Z0-9 _-]/g, "").trim().replace(/\s+/g, "-");
    const fecha = new Date(t.fecha).toISOString().slice(0, 10);
    document.title = `Trabajo-${nombreCliente}-${fecha}`;
    function restaurarTitulo() {
      document.title = tituloOriginal;
      window.removeEventListener("afterprint", restaurarTitulo);
    }
    window.addEventListener("afterprint", restaurarTitulo);
    setTimeout(() => window.print(), 100);
  }

  async function exportarExcel() {
    const XLSX = await import("xlsx");
    // El Excel incluye todo el filtro, no solo la página que se está viendo.
    const { data: todos, error: errExport } = await consultaFiltrada();
    if (errExport) {
      setError("No se pudo exportar: " + errExport.message);
      return;
    }
    const filas = (todos || []).map((t) => ({
      "N°": nro(t.numero) || "",
      Fecha: new Date(t.fecha).toLocaleString("es-MX"),
      Tipo: t.tipo,
      Estado: t.confirmado ? "Realizado" : "Pendiente",
      Cliente: t.cliente || "",
      Obra: t.fabricacion_id ? (obraPorId[t.fabricacion_id]?.nombre || "") : "",
      Descripción: t.descripcion || "",
      Cantidad: t.cantidad ?? "",
      "Duración (min)": t.duracion_minutos ?? "",
      "Duración (horas)": t.duracion_horas ?? "",
      "Largo (mm)": t.largo_mm ?? "",
      "Ancho (mm)": t.ancho_mm ?? "",
      "m²": t.metros_cuadrados ?? "",
      "Detalle cortes DXF": detalleCortes(t).map((d) => `${d.nombre} x${d.cantidad ?? "—"}${d.largo && d.ancho ? ` (${d.largo}x${d.ancho}mm${d.area != null ? ` = ${d.area.toFixed(3)}m²` : ""})` : ""}`).join(" | "),
      Material: t.material || "",
      Usuario: t.usuario_email || "",
    }));
    const hoja = XLSX.utils.json_to_sheet(filas);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Trabajos");
    XLSX.writeFile(libro, `trabajos-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  if (rol && !puedeAcceder) return null;

  return (
    <>
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Wrench size={20} color="#F4791E" />
          <h1 className="font-display text-3xl font-semibold">Trabajos — Corte Láser / Tornería</h1>
        </div>
        <button onClick={exportarExcel} className="flex items-center gap-1.5 bg-white border border-line text-ink px-4 py-2 rounded-sm text-sm font-medium hover:bg-[#F2EEE3] transition-colors">
          <Download size={16} /> Exportar a Excel
        </button>
      </div>

      {error && <p className="text-sm text-red mb-4">Error: {error}</p>}
      {confirmacion && <p className="text-sm text-green mb-4">{confirmacion}</p>}

      <div className="flex flex-col xl:flex-row gap-6 items-start">
        <form onSubmit={submit} className="bg-white border border-line rounded-sm p-4 sm:p-6 w-full max-w-2xl xl:max-w-none xl:w-[520px] xl:shrink-0">
          {editingId && (
            <div className="flex items-center justify-between bg-[#F2EEE3] border border-line rounded-sm px-3 py-2 mb-4 text-xs text-[#6B6558]">
              Editando trabajo existente
              <button type="button" onClick={abrirNuevo} className="text-[#3B5166] hover:underline flex items-center gap-1">
                <X size={13} /> Cancelar edición
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            <Field label="Tipo de trabajo">
              <div className="flex gap-2">
                {TIPOS.map((t) => (
                  <button
                    type="button"
                    key={t}
                    disabled={!!editingId}
                    onClick={() => setForm({ ...form, tipo: t })}
                    className="flex-1 py-2 rounded-sm text-sm font-medium border transition-colors disabled:opacity-50"
                    style={{
                      backgroundColor: form.tipo === t ? "#4A4B4D" : "white",
                      color: form.tipo === t ? "white" : "#1C1F1C",
                      borderColor: form.tipo === t ? "transparent" : "#D8D2C4",
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Cliente">
              <input className={inputCls} value={form.cliente} onChange={(e) => setForm({ ...form, cliente: e.target.value })} placeholder="Ej. Simonetti Montajes" />
            </Field>
          </div>

          <Field label="Descripción">
            <input className={inputCls} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} placeholder="Ej. Corte de placas 3mm" />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            {!esLaser && (
              <Field label="Cantidad">
                <input type="number" className={inputCls} value={form.cantidad} onChange={(e) => setForm({ ...form, cantidad: e.target.value })} />
              </Field>
            )}
            {esLaser ? (
              <Field label="Duración (min)">
                <input type="number" className={inputCls} value={form.duracion_minutos} onChange={(e) => setForm({ ...form, duracion_minutos: e.target.value })} />
              </Field>
            ) : (
              <Field label="Duración (horas)">
                <input type="number" step="0.5" className={inputCls} value={form.duracion_horas} onChange={(e) => setForm({ ...form, duracion_horas: e.target.value })} />
              </Field>
            )}
          </div>
          {esLaser && (
            <p className="text-[11px] text-[#8A8578] -mt-1 mb-3">La cantidad y las medidas se cargan por archivo DXF más abajo.</p>
          )}

          {esLaser && (m2Preview != null || corteComputo.porArchivo) && (
            <div className="flex flex-wrap items-center gap-2 bg-[#F2EEE3] border border-line rounded-sm px-3 py-2 mb-3 -mt-1">
              <span className="text-xs text-[#6B6558]">Área total:</span>
              {m2Preview != null && m2Preview > 0 ? (
                <span className="text-sm font-semibold text-ink font-mono">{m2Preview.toFixed(3)} m²</span>
              ) : (
                <span className="text-xs text-[#B25A1E]">cargá cantidad, largo y ancho en cada archivo</span>
              )}
              {corteComputo.porArchivo ? (
                <span className="text-xs text-[#8A8578]">({corteComputo.piezas} piezas en archivos)</span>
              ) : (
                Number(form.cantidad) > 1 && <span className="text-xs text-[#8A8578]">({form.cantidad} piezas)</span>
              )}
              {corteComputo.porArchivo && corteComputo.faltanMedidas && (
                <span className="text-xs text-[#B25A1E]">· faltan medidas en algún archivo</span>
              )}
            </div>
          )}

          <Field label="Material usado">
            <input className={inputCls} value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })} placeholder="Ej. Chapa de acero 3mm" />
          </Field>

          <Field label="Obra (opcional)">
            <select className={inputCls} value={form.fabricacion_id} onChange={(e) => setForm({ ...form, fabricacion_id: e.target.value })}>
              <option value="">— Sin obra asignada —</option>
              {obras
                .filter((o) => o.estado === "abierta" || String(o.id) === form.fabricacion_id)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                    {o.cliente ? ` (${o.cliente})` : ""}
                  </option>
                ))}
            </select>
          </Field>

          {esLaser && (
            <Field label={editingId ? "Archivos DXF: cantidad a cortar por archivo (opcional)" : "Archivos DXF para el operador: cantidad a cortar por archivo (opcional)"}>
              <label className="flex items-center gap-2 border border-dashed border-line rounded-sm px-3 py-2.5 text-sm text-[#6B6558] cursor-pointer hover:bg-[#F2EEE3] transition-colors">
                <Paperclip size={15} />
                {archivosSeleccionados.length > 0 ? `${archivosSeleccionados.length} archivo(s) nuevo(s)` : "Elegir archivos .dxf (podés elegir varios)"}
                <input
                  type="file"
                  accept=".dxf"
                  multiple
                  className="hidden"
                  onChange={(e) => setArchivosSeleccionados(Array.from(e.target.files || []).map((file) => ({ file, cantidad: "1", largo_mm: "", ancho_mm: "" })))}
                />
              </label>
              <p className="text-[11px] text-[#8A8578] mt-1">Marcá cuántas piezas hay que cortar de cada archivo, con su largo y ancho en mm.</p>
              {archivosActuales.length > 0 && (
                <ul className="mt-2 space-y-2">
                  {archivosActuales.map((a, idx) => (
                    <li key={`a${idx}`} className="bg-[#F2EEE3] rounded-sm px-2.5 py-1.5 text-xs text-[#4A463D]">
                      <div className="flex items-center justify-between gap-2">
                        <a href={a.url} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">{a.name}</a>
                        <button type="button" onClick={() => setArchivosActuales((prev) => prev.filter((_, i) => i !== idx))} className="text-[#C7522A] hover:text-red ml-2 shrink-0" title="Quitar archivo">✕</button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                        <label className="block">
                          <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">Cant. a cortar</span>
                          <input type="number" min="0" className={inputCls + " !py-1 !text-xs"} value={a.cantidad} onChange={(e) => setArchivosActuales((prev) => prev.map((x, i) => (i === idx ? { ...x, cantidad: e.target.value } : x)))} placeholder="0" />
                        </label>
                        <label className="block">
                          <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">Largo mm</span>
                          <input type="number" min="0" step="0.01" inputMode="decimal" className={inputCls + " !py-1 !text-xs"} value={a.largo_mm} onChange={(e) => setArchivosActuales((prev) => prev.map((x, i) => (i === idx ? { ...x, largo_mm: e.target.value } : x)))} placeholder="mm" />
                        </label>
                        <label className="block">
                          <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">Ancho mm</span>
                          <input type="number" min="0" step="0.01" inputMode="decimal" className={inputCls + " !py-1 !text-xs"} value={a.ancho_mm} onChange={(e) => setArchivosActuales((prev) => prev.map((x, i) => (i === idx ? { ...x, ancho_mm: e.target.value } : x)))} placeholder="mm" />
                        </label>
                      </div>
                      {areaDeArchivo({ cantidad: a.cantidad, largo_mm: a.largo_mm || form.largo_mm, ancho_mm: a.ancho_mm || form.ancho_mm }, 0, 0) > 0 && (
                        <p className="text-[11px] font-mono text-[#2E6F9E] mt-1">
                          = {areaDeArchivo({ cantidad: a.cantidad, largo_mm: a.largo_mm || form.largo_mm, ancho_mm: a.ancho_mm || form.ancho_mm }, 0, 0).toFixed(3)} m² en este archivo
                        </p>
                      )}
                      <DxfViewer
                        url={a.url}
                        nombre={a.name}
                        alto={150}
                        onMedidas={(largo, ancho) =>
                          setArchivosActuales((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, largo_mm: String(largo), ancho_mm: String(ancho) } : x))
                          )
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
              {archivosSeleccionados.length > 0 && (
                <ul className="mt-2 space-y-2">
                  {archivosSeleccionados.map((item, idx) => (
                    <li key={`s${idx}`} className="bg-[#F7F4EC] rounded-sm px-2.5 py-1.5 text-xs text-[#4A463D]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate pr-2">{item.file?.name || "archivo.dxf"}</span>
                        <button type="button" onClick={() => setArchivosSeleccionados((prev) => prev.filter((_, i) => i !== idx))} className="text-[#C7522A] hover:text-red shrink-0" title="Quitar">✕</button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                        <label className="block">
                          <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">Cant. a cortar</span>
                          <input type="number" min="0" className={inputCls + " !py-1 !text-xs"} value={item.cantidad} onChange={(e) => setArchivosSeleccionados((prev) => prev.map((x, i) => (i === idx ? { ...x, cantidad: e.target.value } : x)))} placeholder="0" />
                        </label>
                        <label className="block">
                          <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">Largo mm</span>
                          <input type="number" min="0" step="0.01" inputMode="decimal" className={inputCls + " !py-1 !text-xs"} value={item.largo_mm} onChange={(e) => setArchivosSeleccionados((prev) => prev.map((x, i) => (i === idx ? { ...x, largo_mm: e.target.value } : x)))} placeholder="mm" />
                        </label>
                        <label className="block">
                          <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">Ancho mm</span>
                          <input type="number" min="0" step="0.01" inputMode="decimal" className={inputCls + " !py-1 !text-xs"} value={item.ancho_mm} onChange={(e) => setArchivosSeleccionados((prev) => prev.map((x, i) => (i === idx ? { ...x, ancho_mm: e.target.value } : x)))} placeholder="mm" />
                        </label>
                      </div>
                      {areaDeArchivo({ cantidad: item.cantidad, largo_mm: item.largo_mm || form.largo_mm, ancho_mm: item.ancho_mm || form.ancho_mm }, 0, 0) > 0 && (
                        <p className="text-[11px] font-mono text-[#2E6F9E] mt-1">
                          = {areaDeArchivo({ cantidad: item.cantidad, largo_mm: item.largo_mm || form.largo_mm, ancho_mm: item.ancho_mm || form.ancho_mm }, 0, 0).toFixed(3)} m² en este archivo
                        </p>
                      )}
                      <DxfViewer
                        file={item.file}
                        nombre={item.file?.name}
                        alto={150}
                        onMedidas={(largo, ancho) =>
                          setArchivosSeleccionados((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, largo_mm: String(largo), ancho_mm: String(ancho) } : x))
                          )
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </Field>
          )}

          <label className="flex items-center gap-2 text-sm text-ink mb-4 mt-1 cursor-pointer">
            <input type="checkbox" checked={form.confirmado} onChange={(e) => setForm({ ...form, confirmado: e.target.checked })} />
            Realizado (el corte ya se hizo y los datos están completos)
          </label>
          {!form.confirmado && (
            <p className="text-xs text-[#B25A1E] -mt-3 mb-4">
              Va a quedar como <b>pendiente</b> hasta que se destilde esta casilla — útil si todavía falta que el operador corte y complete m²/duración.
            </p>
          )}

          <button type="submit" disabled={enviando} className="w-full mt-2 bg-ink text-paper py-2.5 rounded-sm text-sm font-medium hover:bg-[#333731] disabled:opacity-60">
            {enviando ? "Guardando..." : editingId ? "Guardar cambios" : "Registrar trabajo"}
          </button>
        </form>

        <div className="w-full xl:flex-1 xl:min-w-0">
          <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
            <h2 className="font-display text-xl font-semibold text-ink">Historial de trabajos</h2>
            <div className="flex gap-3 flex-wrap">
              <div className="flex gap-1">
                {["Todos", "Pendientes", "Realizados"].map((e) => (
                  <button
                    key={e}
                    onClick={() => { setFiltroEstado(e); setPagina(1); }}
                    className="px-3 py-1.5 rounded-sm text-xs font-medium border transition-colors"
                    style={{
                      backgroundColor: filtroEstado === e ? "#4A4B4D" : "white",
                      color: filtroEstado === e ? "white" : "#4A463D",
                      borderColor: filtroEstado === e ? "transparent" : "#D8D2C4",
                    }}
                  >
                    {e}
                  </button>
                ))}
              </div>
              <div className="flex gap-1">
                {["Todos", ...TIPOS].map((t) => (
                  <button
                    key={t}
                    onClick={() => { setFiltroTipo(t); setPagina(1); }}
                    className="px-3 py-1.5 rounded-sm text-xs font-medium border transition-colors"
                    style={{
                      backgroundColor: filtroTipo === t ? "#4A4B4D" : "white",
                      color: filtroTipo === t ? "white" : "#4A463D",
                      borderColor: filtroTipo === t ? "transparent" : "#D8D2C4",
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <ControlesPaginacion />

          {/* Móvil: tarjetas */}
          <div className="sm:hidden space-y-3">
            {loading && <p className="text-center text-sm text-[#8A8578] py-8">Cargando...</p>}
            {!loading &&
              trabajosPagina.map((t) => (
                <div key={t.id} className="bg-white border border-line rounded-sm p-4">
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    {t.numero != null && (
                      <span className="inline-block text-xs font-medium px-2 py-0.5 rounded-sm bg-ink text-paper">{nro(t.numero)}</span>
                    )}
                    <span
                      className="inline-block text-xs font-medium px-2 py-0.5 rounded-sm"
                      style={{ backgroundColor: t.tipo === "Corte Láser" ? "#EAF0F5" : "#FBEFE6", color: t.tipo === "Corte Láser" ? "#2E6F9E" : "#B25A1E" }}
                    >
                      {t.tipo}
                    </span>
                    <span
                      className="inline-block text-xs font-medium px-2 py-0.5 rounded-sm"
                      style={{ backgroundColor: t.confirmado ? "#EAF0E4" : "#FBEFE6", color: t.confirmado ? "#3D5A2E" : "#B25A1E" }}
                    >
                      {t.confirmado ? "Realizado" : "Pendiente"}
                    </span>
                  </div>
                  <div className="font-medium leading-snug">{t.cliente || "Sin cliente"}</div>
                  {t.descripcion && <p className="text-sm text-[#4A463D] mt-0.5">{t.descripcion}</p>}
                  {t.fabricacion_id && (
                    <p className="text-xs text-[#3B5166] mt-1">
                      Obra: <span className="font-medium">{obraPorId[t.fabricacion_id]?.nombre || "—"}</span>
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm mt-2.5 pt-2.5 border-t border-[#EFEBE0]">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">Cantidad</span>
                      <span className="font-mono">{t.cantidad ?? "—"}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">Duración</span>
                      <span className="font-mono">
                        {t.tipo === "Corte Láser"
                          ? (t.duracion_minutos != null ? `${t.duracion_minutos} min` : "—")
                          : (t.duracion_horas != null ? `${t.duracion_horas} h` : "—")}
                      </span>
                    </div>
                    {t.metros_cuadrados != null && (
                      <div>
                        <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">m²</span>
                        <span className="font-mono">{Number(t.metros_cuadrados).toFixed(3)} m²</span>
                      </div>
                    )}
                    <div>
                      <span className="block text-[10px] uppercase tracking-wide text-[#8A8578]">Fecha</span>
                      <span className="font-mono text-[#6B6558]">{new Date(t.fecha).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-3">
                    <div className="flex gap-2 flex-wrap">
                      <button
                        onClick={() => alternarConfirmado(t)}
                        disabled={guardandoEstado === t.id}
                        className="flex items-center gap-1.5 px-3 py-2 border border-line rounded-sm text-sm font-medium disabled:opacity-50"
                        style={{ color: t.confirmado ? "#B25A1E" : "#3D5A2E" }}
                        title={t.confirmado ? "Marcar como pendiente" : "Marcar como realizado"}
                      >
                        {t.confirmado ? <Clock size={15} /> : <CheckCircle2 size={15} />}
                        {guardandoEstado === t.id ? "Guardando..." : t.confirmado ? "Pendiente" : "Realizado"}
                      </button>
                      <button onClick={() => abrirEditar(t)} className="flex items-center gap-1.5 px-3 py-2 border border-line rounded-sm text-sm font-medium text-ink">
                        <Pencil size={15} /> Editar
                      </button>
                      <button onClick={() => imprimirTarjeta(t)} className="flex items-center gap-1.5 px-3 py-2 border border-line rounded-sm text-sm font-medium text-ink">
                        <Printer size={15} /> Tarjeta
                      </button>
                    </div>
                    {archivosDe(t).length > 0 && (
                      <button onClick={() => setArchivosAbiertos(t)} className="flex items-center gap-1 text-xs text-[#3B5166] hover:underline shrink-0">
                        <FileText size={14} /> +{archivosDe(t).length}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            {!loading && trabajos.length === 0 && <p className="text-center text-sm text-[#8A8578] py-8">Sin trabajos para este filtro</p>}
          </div>

          <div className="hidden sm:block bg-white border border-line rounded-sm overflow-x-auto w-full">
            <table className="w-full text-sm min-w-[1080px]">
              <thead>
                <tr className="text-left text-xs uppercase text-[#6B6558] border-b border-line">
                  <th className="px-4 py-3 font-medium">N°</th>
                  <th className="px-4 py-3 font-medium">Fecha</th>
                  <th className="px-4 py-3 font-medium">Tipo</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Obra</th>
                  <th className="px-4 py-3 font-medium">Descripción</th>
                  <th className="px-4 py-3 font-medium">Cant.</th>
                  <th className="px-4 py-3 font-medium">Duración</th>
                  <th className="px-4 py-3 font-medium">m²</th>
                  <th className="px-4 py-3 font-medium">Archivo</th>
                  <th className="px-4 py-3 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={12} className="px-4 py-8 text-center text-sm text-[#8A8578]">Cargando...</td></tr>}
                {!loading && trabajosPagina.map((t, idx) => (
                  <tr key={t.id} className={`${idx % 2 === 1 ? "bg-[#F7F4EC]" : ""} ${idx !== trabajosPagina.length - 1 ? "border-b border-[#EFEBE0]" : ""}`}>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">{t.numero != null ? nro(t.numero) : "—"}</td>
                    <td className="px-4 py-3 text-[#6B6558] font-mono whitespace-nowrap">{new Date(t.fecha).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td className="px-4 py-3">
                      <span
                        className="inline-block text-xs font-medium px-2 py-0.5 rounded-sm whitespace-nowrap"
                        style={{
                          backgroundColor: t.tipo === "Corte Láser" ? "#EAF0F5" : "#FBEFE6",
                          color: t.tipo === "Corte Láser" ? "#2E6F9E" : "#B25A1E",
                        }}
                      >
                        {t.tipo}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => alternarConfirmado(t)}
                        disabled={guardandoEstado === t.id}
                        title={t.confirmado ? "Marcar como pendiente" : "Marcar como realizado"}
                        className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-sm whitespace-nowrap hover:opacity-75 disabled:opacity-50"
                        style={{ backgroundColor: t.confirmado ? "#EAF0E4" : "#FBEFE6", color: t.confirmado ? "#3D5A2E" : "#B25A1E" }}
                      >
                        {t.confirmado ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                        {guardandoEstado === t.id ? "Guardando..." : t.confirmado ? "Realizado" : "Pendiente"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-[#4A463D] whitespace-nowrap">{t.cliente || "—"}</td>
                    <td className="px-4 py-3 text-[#3B5166] whitespace-nowrap">
                      {t.fabricacion_id ? (obraPorId[t.fabricacion_id]?.nombre || "—") : "—"}
                    </td>
                    <td className="px-4 py-3 text-[#4A463D]">{t.descripcion || "—"}</td>
                    <td className="px-4 py-3 font-mono">{t.cantidad ?? "—"}</td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      {t.tipo === "Corte Láser"
                        ? (t.duracion_minutos != null ? `${t.duracion_minutos} min` : "—")
                        : (t.duracion_horas != null ? `${t.duracion_horas} h` : "—")}
                    </td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">{t.metros_cuadrados != null ? `${Number(t.metros_cuadrados).toFixed(3)} m²` : "—"}</td>
                    <td className="px-4 py-3">
                      {archivosDe(t).length > 0 ? (
                        <button onClick={() => setArchivosAbiertos(t)} className="inline-flex items-center gap-1 text-xs text-[#3B5166] hover:underline">
                          <FileText size={13} /> +{archivosDe(t).length}
                        </button>
                      ) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-3">
                        <button onClick={() => abrirEditar(t)} className="text-[#4A4B4D] hover:opacity-70" title="Editar / Completar">
                          <Pencil size={15} />
                        </button>
                        <button onClick={() => imprimirTarjeta(t)} className="text-[#4A4B4D] hover:opacity-70" title="Descargar tarjeta PDF">
                          <Printer size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && trabajos.length === 0 && (
                  <tr><td colSpan={12} className="px-4 py-8 text-center text-sm text-[#8A8578]">Sin trabajos para este filtro</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="hidden sm:block mt-3">
            <ControlesPaginacion />
          </div>
        </div>
      </div>

      {tarjeta && (
        <DocPrint titulo={tarjeta.tipo} numero={tarjeta.numero != null ? nro(tarjeta.numero) : null}>
          <DocGrid
            datos={[
              { label: "Fecha", valor: new Date(tarjeta.fecha).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" }) },
              { label: "Estado", valor: tarjeta.confirmado ? "Realizado" : "Pendiente" },
              { label: "Cliente", valor: tarjeta.cliente || "—" },
              { label: "Obra", valor: tarjeta.fabricacion_id ? (obraPorId[tarjeta.fabricacion_id]?.nombre || "—") : "—" },
              { label: "Cantidad", valor: tarjeta.cantidad ?? "—" },
              {
                label: "Duración",
                valor:
                  tarjeta.tipo === "Corte Láser"
                    ? (tarjeta.duracion_minutos != null ? `${tarjeta.duracion_minutos} min` : "—")
                    : (tarjeta.duracion_horas != null ? `${tarjeta.duracion_horas} h` : "—"),
              },
              { label: "Material", valor: tarjeta.material || "—" },
              { label: "Registrado por", valor: tarjeta.usuario_email || "—" },
            ]}
          />
          {tarjeta.descripcion && <DocNota label="Descripción" texto={tarjeta.descripcion} />}
          {tarjeta.tipo === "Corte Láser" && detalleCortes(tarjeta).some((d) => d.cantidad) && (
            <DocTabla head={[{ label: "Archivo" }, { label: "Cant." }, { label: "Medidas" }, { label: "m²", align: "right" }]}>
              {detalleCortes(tarjeta).filter((d) => d.cantidad).map((d, i) => (
                <DocFila
                  key={i}
                  zebra={i % 2 === 1}
                  celdas={[
                    { valor: d.nombre },
                    { valor: `x${d.cantidad}` },
                    { valor: d.largo && d.ancho ? `${d.largo}x${d.ancho}mm` : "—" },
                    { valor: d.area != null ? `${d.area.toFixed(3)} m²` : "—", align: "right" },
                  ]}
                />
              ))}
            </DocTabla>
          )}
          {tarjeta.tipo === "Corte Láser" && tarjeta.metros_cuadrados != null && (
            <p style={{ textAlign: "right", fontSize: 14, fontWeight: "bold" }}>
              Área total: {Number(tarjeta.metros_cuadrados).toFixed(3)} m²
            </p>
          )}
        </DocPrint>
      )}

      {archivosAbiertos && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setArchivosAbiertos(null)}>
          <div className="bg-card w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-sm border border-line shadow-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-lg font-semibold">Archivos DXF</h3>
              <button onClick={() => setArchivosAbiertos(null)} className="text-[#8A8578] hover:text-ink" aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-[#6B6558] mb-3">
              {archivosAbiertos.cliente || "Sin cliente"} · {archivosDe(archivosAbiertos).length} archivo{archivosDe(archivosAbiertos).length !== 1 ? "s" : ""}
            </p>
            <ul className="space-y-2">
              {detalleCortes(archivosAbiertos).map((d, i) => {
                const a = archivosDe(archivosAbiertos)[i];
                return (
                  <li key={i} className="bg-[#F7F4EC] rounded-sm px-3 py-2">
                    <a href={a?.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-[#3B5166] hover:underline">
                      <FileText size={14} /> <span className="truncate">{d.nombre}</span>
                    </a>
                    {(d.cantidad || d.largo || d.ancho) && (
                      <p className="text-xs text-[#6B6558] mt-1 font-mono">
                        {d.cantidad ? `x${d.cantidad}` : ""}
                        {d.largo && d.ancho ? ` · ${d.largo}x${d.ancho}mm` : ""}
                        {d.area != null ? ` = ${d.area.toFixed(3)}m²` : ""}
                      </p>
                    )}
                    {a?.url && <DxfViewer url={a.url} nombre={d.nombre} alto={200} />}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
