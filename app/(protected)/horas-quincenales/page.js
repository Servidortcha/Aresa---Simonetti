"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { useAuth } from "../../../lib/AuthContext";
import {
  Clock,
  Plus,
  X,
  Pencil,
  Trash2,
  Printer,
  Loader2,
  Sparkles,
  ImagePlus,
  Users,
  FileSpreadsheet,
  Download,
} from "lucide-react";
import { DocPrint, DocGrid, DocTabla, DocFila, DocNota, DocFirmas } from "../../../components/DocPrint";
import { abrirArchivoFirmado, urlFirmada } from "../../../lib/archivos";
import { useBorrador } from "../../../lib/useBorrador";

const inputCls =
  "w-full px-3 py-2 bg-white border border-line rounded-sm text-sm text-ink focus:outline-none focus:ring-2 focus:ring-green focus:border-transparent";
const textareaCls = inputCls + " resize-y min-h-[70px]";

const MESES = {
  ene: 1,
  feb: 2,
  mar: 3,
  abr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  ago: 8,
  sep: 9,
  set: 9,
  oct: 10,
  nov: 11,
  dic: 12,
};

let seqColumnas = 0;
function nuevaKey() {
  seqColumnas += 1;
  return "c" + seqColumnas;
}

function Field({ label, children }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs uppercase tracking-wide text-[#6B6558] mb-1">{label}</span>
      {children}
    </label>
  );
}

function todayISO() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function restarDias(iso, dias) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() - dias);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function formatFecha(fecha) {
  if (!fecha) return "—";
  return new Date(fecha + "T00:00:00").toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function nombreMes(iso) {
  if (!iso) return "—";
  const txt = new Date(iso + "T00:00:00").toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

function mesDeFecha(iso) {
  return (iso || todayISO()).slice(0, 7);
}

function rangoDeMes(mes) {
  const [anio, m] = String(mes || mesDeFecha(todayISO())).split("-").map(Number);
  const ultimo = new Date(anio, m, 0).getDate();
  return {
    desde: `${anio}-${String(m).padStart(2, "0")}-01`,
    hasta: `${anio}-${String(m).padStart(2, "0")}-${String(ultimo).padStart(2, "0")}`,
  };
}

function fmtMin(total) {
  const min = Math.max(0, Math.round(Number(total) || 0));
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

// Acepta "11:50", "121:37", "11h50" o "11,5" (horas decimales) y devuelve minutos.
function aMinutos(valor) {
  if (typeof valor === "number" && Number.isFinite(valor)) {
    return Math.max(0, Math.round(valor * 60));
  }
  const s = String(valor ?? "").trim();
  if (!s) return 0;

  const hm = s.match(/^(\d{1,4})\s*[:hH]\s*(\d{1,2})$/);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);

  const dec = s.replace(",", ".").match(/^(\d{1,4}(?:\.\d{1,2})?)$/);
  if (dec) return Math.max(0, Math.round(Number(dec[1]) * 60));

  return 0;
}

function aDias(valor) {
  if (typeof valor === "number" && Number.isFinite(valor)) return Math.max(0, Math.round(valor));
  const n = Number(String(valor ?? "").replace(",", ".").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

function normalizarTexto(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// "PERIODO 24-OCT AL 7-NOV" -> { desde: "2026-10-24", hasta: "2026-11-07" }
function parsearPeriodo(label) {
  const n = normalizarTexto(label);
  if (!n) return null;
  const m = n.match(/(\d{1,2})\s*([a-z]{3,})[a-z]*\s*(?:al|a|hasta)\s*(\d{1,2})\s*([a-z]{3,})/);
  if (!m) return null;

  const mes1 = MESES[m[2].slice(0, 3)];
  const mes2 = MESES[m[4].slice(0, 3)];
  if (!mes1 || !mes2) return null;

  const anio = new Date().getFullYear();
  const desde = `${anio}-${String(mes1).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  const anioFin = mes2 < mes1 ? anio + 1 : anio;
  const hasta = `${anioFin}-${String(mes2).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;

  if (hasta < desde) return null;
  return { desde, hasta };
}

// "RECUENTO ... MES: OCTUBRE" -> "2026-10"
function parsearMes(label) {
  const n = normalizarTexto(label);
  if (!n) return null;
  const m = n.match(/\b(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\b/);
  if (!m) return null;
  const mes = MESES[m[1]];
  if (!mes) return null;
  const anio = (n.match(/\b(20\d{2})\b/) || [])[1];
  return `${anio ? Number(anio) : new Date().getFullYear()}-${String(mes).padStart(2, "0")}`;
}

function nombreSeguro(nombre) {
  return String(nombre || "archivo")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(-80);
}

function normalizarColumnas(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => {
      if (typeof c === "string") {
        return { nombre: c, tipo: /d[ií]as?|jornales?/i.test(c) ? "dias" : "horas" };
      }
      const nombre = String(c?.nombre || "");
      const tipo = c?.tipo === "dias" || /d[ií]as?|jornales?/i.test(nombre) ? "dias" : "horas";
      return { nombre, tipo };
    })
    .filter((c) => c.nombre);
}

function valoresDe(p) {
  if (Array.isArray(p?.valores)) return p.valores;
  if (Array.isArray(p?.minutos)) return p.minutos;
  return [];
}

function totalHorasPersona(p, cols) {
  const valores = valoresDe(p);
  return (cols || []).reduce(
    (acc, c, i) => (c.tipo === "dias" ? acc : acc + (Number(valores[i]) || 0)),
    0
  );
}

function totalColumnaStored(detalle, i) {
  return (detalle || []).reduce((acc, p) => acc + (Number(valoresDe(p)[i]) || 0), 0);
}

export default function HorasQuincenalesPage() {
  const { rol, session } = useAuth();
  const router = useRouter();
  const esGestion = rol === "admin" || rol === "subadmin";
  const esSupervision = rol === "supervision";
  const soloLectura = esSupervision;

  const [tab, setTab] = useState("quincenal");

  const [frentes, setFrentes] = useState([]);
  const [personasPorFrente, setPersonasPorFrente] = useState({});
  const [cargas, setCargas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [migracionFaltante, setMigracionFaltante] = useState(false);
  const [confirmacion, setConfirmacion] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [tipo, setTipo] = useState("quincenal");
  const [mes, setMes] = useState(mesDeFecha(todayISO()));
  const [desde, setDesde] = useState(restarDias(todayISO(), 13));
  const [hasta, setHasta] = useState(todayISO());
  const [fechaEntrega, setFechaEntrega] = useState(todayISO());
  const [observaciones, setObservaciones] = useState("");
  const [columnas, setColumnas] = useState([]);
  const [filas, setFilas] = useState([]);
  const [archivo, setArchivo] = useState(null);
  const [archivoNuevo, setArchivoNuevo] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [excel, setExcel] = useState(null);
  const [excelNuevo, setExcelNuevo] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [progreso, setProgreso] = useState("");

  const [iaDisponible, setIaDisponible] = useState(null);
  const [iaLeyendo, setIaLeyendo] = useState(false);
  const [iaMensaje, setIaMensaje] = useState("");
  const [iaError, setIaError] = useState(false);

  const [confirmarBorrar, setConfirmarBorrar] = useState(null);
  const [imprimirCarga, setImprimirCarga] = useState(null);

  const archivoInputRef = useRef(null);
  const excelInputRef = useRef(null);
  const previewRef = useRef(null);

  // Borrador local de la planilla nueva: nombres, columnas y horas quedan
  // en el dispositivo hasta que se guarda en el servidor.
  const datosBorrador = useMemo(
    () => ({ tipo, mes, desde, hasta, fechaEntrega, observaciones, columnas, filas }),
    [tipo, mes, desde, hasta, fechaEntrega, observaciones, columnas, filas]
  );
  const { recuperado: borradorRecuperado, limpiarBorrador } = useBorrador(
    `borrador:horas:${session?.user?.id || "anon"}`,
    datosBorrador,
    {
      habilitado: showForm && !editing,
      onRestaurar: (d) => {
        if (d.tipo) setTipo(d.tipo);
        if (d.mes) setMes(d.mes);
        if (d.desde) setDesde(d.desde);
        if (d.hasta) setHasta(d.hasta);
        if (d.fechaEntrega) setFechaEntrega(d.fechaEntrega);
        setObservaciones(d.observaciones || "");
        if (Array.isArray(d.columnas) && d.columnas.length) setColumnas(d.columnas);
        if (Array.isArray(d.filas) && d.filas.length) setFilas(d.filas);
      },
    }
  );

  useEffect(() => {
    if (rol && !["admin", "subadmin", "encargado", "supervision"].includes(rol)) {
      router.replace("/ingreso-egreso");
    }
  }, [rol, router]);

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (soloLectura) return;
    let activo = true;
    fetch("/api/ai/horas")
      .then((r) => r.json())
      .then((d) => {
        if (activo) setIaDisponible(Boolean(d?.disponible));
      })
      .catch(() => {
        if (activo) setIaDisponible(false);
      });
    return () => {
      activo = false;
    };
  }, [soloLectura]);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  async function cargar() {
    setLoading(true);
    const [
      { data: frentesData, error: eFrentes },
      { data: cargasData, error: eCargas },
      { data: personasData },
    ] = await Promise.all([
      supabase.from("frentes_trabajo").select("id, nombre").order("nombre"),
      supabase.from("horas_quincenales").select("*").order("desde", { ascending: false }),
      supabase.from("frente_personas").select("frente_id, nombre"),
    ]);

    setFrentes(frentesData || []);

    const map = {};
    (personasData || []).forEach((p) => {
      (map[p.frente_id] = map[p.frente_id] || []).push(p.nombre);
    });
    setPersonasPorFrente(map);

    if (eCargas && /does not exist|no existe|schema cache/i.test(eCargas.message || "")) {
      setMigracionFaltante(true);
      setCargas([]);
      setError(null);
    } else if (eFrentes || eCargas) {
      setError((eFrentes || eCargas).message);
    } else {
      const lista = cargasData || [];
      setMigracionFaltante(lista.length > 0 && !("tipo" in lista[0]));
      setCargas(lista);
      setError(null);
    }

    setLoading(false);
  }

  const personasTodas = useMemo(() => {
    const set = new Set();
    Object.values(personasPorFrente).forEach((lista) => {
      (lista || []).forEach((n) => {
        if (n) set.add(n);
      });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [personasPorFrente]);

  const cargasTab = useMemo(
    () => cargas.filter((c) => (c.tipo || "quincenal") === tab),
    [cargas, tab]
  );

  const totalGeneral = useMemo(
    () =>
      filas.reduce(
        (acc, f) =>
          acc +
          columnas.reduce(
            (a, c) => (c.tipo === "dias" ? a : a + aMinutos(f.valores?.[c.key])),
            0
          ),
        0
      ),
    [filas, columnas]
  );

  function limpiarArchivo() {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }
    setPreviewUrl(null);
    setArchivoNuevo(null);
    setArchivo(null);
    setExcelNuevo(null);
    setExcel(null);
    setIaMensaje("");
    setIaError(false);
  }

  function columnasIniciales() {
    return frentes.length
      ? frentes.map((f) => ({ key: nuevaKey(), nombre: f.nombre, tipo: "horas" }))
      : [{ key: nuevaKey(), nombre: "", tipo: "horas" }];
  }

  function abrirNuevo() {
    if (migracionFaltante) {
      setError("Primero aplicá la migración 0044_horas_mensuales.sql en Supabase.");
      return;
    }
    setEditing(null);
    setTipo(tab);
    setMes(mesDeFecha(todayISO()));
    setDesde(restarDias(todayISO(), 13));
    setHasta(todayISO());
    setFechaEntrega(todayISO());
    setObservaciones("");
    setColumnas(columnasIniciales());
    setFilas([]);
    limpiarArchivo();
    setShowForm(true);
  }

  function abrirEditar(carga) {
    const cols = normalizarColumnas(carga.columnas).map((c) => ({
      key: nuevaKey(),
      nombre: c.nombre,
      tipo: c.tipo,
    }));

    const detalle = Array.isArray(carga.detalle) ? carga.detalle : [];
    const filasCarga = detalle.map((p) => {
      const valores = {};
      const vals = valoresDe(p);
      cols.forEach((c, i) => {
        const n = Number(vals[i]) || 0;
        valores[c.key] = c.tipo === "dias" ? String(n) : fmtMin(n);
      });
      return { nombre: p.nombre || "", valores };
    });

    setEditing(carga);
    setTipo(carga.tipo === "mensual" ? "mensual" : "quincenal");
    setMes(mesDeFecha(carga.desde));
    setDesde(carga.desde || restarDias(todayISO(), 13));
    setHasta(carga.hasta || todayISO());
    setFechaEntrega(carga.fecha_entrega || todayISO());
    setObservaciones(carga.observaciones || "");
    setColumnas(cols.length ? cols : columnasIniciales());
    setFilas(filasCarga);
    limpiarArchivo();
    if (carga.archivo?.path || carga.archivo?.url) {
      setArchivo(carga.archivo);
      urlFirmada("horas-quincenales", carga.archivo)
        .then((u) => setPreviewUrl(u))
        .catch(() => setPreviewUrl(null));
    }
    if (carga.excel?.path || carga.excel?.url) setExcel(carga.excel);
    setShowForm(true);
  }

  function cerrarFormulario() {
    limpiarArchivo();
    setShowForm(false);
  }

  function cambiarTipo(nuevo) {
    if (nuevo === tipo) return;
    if (nuevo === "mensual") {
      setMes(mesDeFecha(desde));
    } else {
      const r = rangoDeMes(mes);
      setDesde(r.desde);
      setHasta(r.hasta);
    }
    setTipo(nuevo);
  }

  function actualizarFila(idx, nombre) {
    setFilas((prev) => prev.map((f, i) => (i === idx ? { ...f, nombre } : f)));
  }

  function actualizarCelda(idx, key, valor) {
    setFilas((prev) =>
      prev.map((f, i) => (i === idx ? { ...f, valores: { ...f.valores, [key]: valor } } : f))
    );
  }

  function normalizarCelda(idx, col) {
    setFilas((prev) =>
      prev.map((f, i) => {
        if (i !== idx) return f;
        const raw = f.valores?.[col.key];
        const formateado = col.tipo === "dias" ? String(aDias(raw)) : fmtMin(aMinutos(raw));
        return { ...f, valores: { ...f.valores, [col.key]: formateado } };
      })
    );
  }

  function agregarFila() {
    setFilas((prev) => [...prev, { nombre: "", valores: {} }]);
  }

  function quitarFila(idx) {
    setFilas((prev) => prev.filter((_, i) => i !== idx));
  }

  function cargarPersonal() {
    setFilas((prev) => {
      const existentes = new Set(prev.map((f) => f.nombre.trim().toLowerCase()).filter(Boolean));
      const nuevas = personasTodas
        .filter((n) => !existentes.has(String(n).trim().toLowerCase()))
        .map((nombre) => ({ nombre, valores: {} }));
      return [...prev, ...nuevas];
    });
  }

  function renombrarColumna(key, nombre) {
    setColumnas((prev) => prev.map((c) => (c.key === key ? { ...c, nombre } : c)));
  }

  function cambiarTipoColumna(key, nuevoTipo) {
    setColumnas((prev) =>
      prev.map((c) => {
        if (c.key !== key) return c;
        if (c.tipo === nuevoTipo) return c;
        // Al cambiar el tipo, reformateamos los valores cargados.
        setFilas((filasPrev) =>
          filasPrev.map((f) => {
            const raw = f.valores?.[key];
            const numero = c.tipo === "dias" ? aDias(raw) : aMinutos(raw);
            return {
              ...f,
              valores: {
                ...f.valores,
                [key]: nuevoTipo === "dias" ? String(Math.round(numero / 60)) : fmtMin(numero),
              },
            };
          })
        );
        return { ...c, tipo: nuevoTipo };
      })
    );
  }

  function agregarColumna() {
    setColumnas((prev) => [...prev, { key: nuevaKey(), nombre: "", tipo: "horas" }]);
  }

  function quitarColumna(key) {
    setColumnas((prev) => prev.filter((c) => c.key !== key));
  }

  async function leerHoras(file) {
    setIaLeyendo(true);
    setIaError(false);
    setIaMensaje("Leyendo la planilla con IA...");
    try {
      const {
        data: { session: sesionActual },
      } = await supabase.auth.getSession();
      if (!sesionActual?.access_token) throw new Error("Tu sesión venció. Volvé a iniciar sesión.");

      const fd = new FormData();
      fd.append("archivo", file);

      const res = await fetch("/api/ai/horas", {
        method: "POST",
        headers: { Authorization: `Bearer ${sesionActual.access_token}` },
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "No se pudo leer la planilla.");

      const colsRaw = json?.datos?.columnas || [];
      const personas = json?.datos?.personas || [];

      if (!colsRaw.length || !personas.length) {
        setIaError(true);
        setIaMensaje(
          "No se detectaron personas ni columnas en la imagen. Probá con una foto más nítida o cargá las horas a mano."
        );
        return;
      }

      const nuevasCols = colsRaw.map((c) => ({
        key: nuevaKey(),
        nombre: String(c.nombre || ""),
        tipo: c.tipo === "dias" ? "dias" : "horas",
      }));

      setColumnas(nuevasCols);
      setFilas(
        personas.map((p) => {
          const valores = {};
          nuevasCols.forEach((c, i) => {
            const n = Number(p.valores?.[i]) || 0;
            valores[c.key] = c.tipo === "dias" ? String(n) : fmtMin(n);
          });
          return { nombre: p.nombre || "", valores };
        })
      );

      const tipoDetectado = json?.datos?.tipo === "mensual" ? "mensual" : "quincenal";
      setTipo(tipoDetectado);

      let detallePeriodo = "";
      if (tipoDetectado === "mensual") {
        const m = parsearMes(json?.datos?.periodo);
        if (m) {
          setMes(m);
          detallePeriodo = ` de ${nombreMes(`${m}-01`)}`;
        }
      } else {
        const r = parsearPeriodo(json?.datos?.periodo);
        if (r) {
          setDesde(r.desde);
          setHasta(r.hasta);
          detallePeriodo = ` del ${formatFecha(r.desde)} al ${formatFecha(r.hasta)}`;
        }
      }

      setIaMensaje(
        `Se detectaron ${personas.length} persona(s) y ${nuevasCols.length} columna(s)${detallePeriodo}. Revisá los datos antes de guardar.`
      );
    } catch (err) {
      setIaError(true);
      setIaMensaje("No se pudo leer automáticamente: " + err.message);
    } finally {
      setIaLeyendo(false);
    }
  }

  function onFoto(e) {
    const file = e.target.files?.[0] || null;
    e.target.value = "";
    if (!file) return;

    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }
    setIaMensaje("");
    setIaError(false);

    if (file.size > 4 * 1024 * 1024) {
      setIaError(true);
      setIaMensaje(
        `La imagen pesa ${(file.size / (1024 * 1024)).toFixed(1)} MB y el límite es 4 MB. Sacá la foto con menos resolución.`
      );
      return;
    }

    const url = URL.createObjectURL(file);
    previewRef.current = url;
    setPreviewUrl(url);
    setArchivoNuevo(file);

    if (iaDisponible !== false) leerHoras(file);
  }

  function onExcel(e) {
    const file = e.target.files?.[0] || null;
    e.target.value = "";
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError("El Excel supera los 15 MB.");
      return;
    }
    setExcelNuevo(file);
  }

  async function guardar(e) {
    e.preventDefault();
    setError(null);

    const rango = tipo === "mensual" ? rangoDeMes(mes) : { desde, hasta };

    if (!rango.desde || !rango.hasta) {
      setError(tipo === "mensual" ? "Elegí el mes." : "Completá el período de la quincena.");
      return;
    }
    if (rango.hasta < rango.desde) {
      setError("La fecha final no puede ser anterior a la inicial.");
      return;
    }

    const colsLimpias = columnas
      .map((c) => ({ key: c.key, nombre: String(c.nombre || "").trim(), tipo: c.tipo }))
      .filter((c) => c.nombre);

    if (colsLimpias.length === 0) {
      setError("Agregá al menos una columna de horas (frente u obra).");
      return;
    }

    const filasLimpias = filas
      .map((f) => ({
        nombre: String(f.nombre || "").trim(),
        valores: colsLimpias.map((c) =>
          c.tipo === "dias" ? aDias(f.valores?.[c.key]) : aMinutos(f.valores?.[c.key])
        ),
      }))
      .filter((f) => f.nombre);

    if (filasLimpias.length === 0) {
      setError("Agregá al menos una persona con sus horas.");
      return;
    }

    const totalMin = filasLimpias.reduce(
      (acc, f) =>
        acc + f.valores.reduce((a, v, i) => (colsLimpias[i].tipo === "dias" ? a : a + v), 0),
      0
    );

    setEnviando(true);
    try {
      let archivoFinal = archivo;
      let excelFinal = excel;

      if (archivoNuevo) {
        setProgreso("Subiendo la imagen...");
        const path = `${session?.user?.id || "general"}/${Date.now()}-${nombreSeguro(
          archivoNuevo.name || "planilla.jpg"
        )}`;
        const { error: upErr } = await supabase.storage
          .from("horas-quincenales")
          .upload(path, archivoNuevo, { cacheControl: "3600", upsert: false });
        if (upErr) throw new Error("Error al subir la imagen: " + upErr.message);
        archivoFinal = {
          name: archivoNuevo.name || "planilla",
          path,
          type: archivoNuevo.type || "",
        };
      }

      if (excelNuevo) {
        setProgreso("Subiendo el Excel...");
        const path = `${session?.user?.id || "general"}/${Date.now()}-${nombreSeguro(
          excelNuevo.name || "horas.xlsx"
        )}`;
        const { error: upErr } = await supabase.storage
          .from("horas-quincenales")
          .upload(path, excelNuevo, { cacheControl: "3600", upsert: false });
        if (upErr) throw new Error("Error al subir el Excel: " + upErr.message);
        excelFinal = {
          name: excelNuevo.name || "horas.xlsx",
          path,
          type: excelNuevo.type || "",
        };
      }

      setProgreso("Guardando...");

      const payload = {
        tipo,
        desde: rango.desde,
        hasta: rango.hasta,
        fecha_entrega: fechaEntrega || null,
        columnas: colsLimpias.map((c) => ({ nombre: c.nombre, tipo: c.tipo })),
        detalle: filasLimpias,
        total_minutos: totalMin,
        total_horas: Math.round((totalMin / 60) * 100) / 100,
        observaciones: observaciones.trim() || null,
        archivo: archivoFinal || null,
        excel: excelFinal || null,
        usuario_email: session?.user?.email || null,
        usuario_id: session?.user?.id || null,
      };

      const { error: err } = editing
        ? await supabase.from("horas_quincenales").update(payload).eq("id", editing.id)
        : await supabase.from("horas_quincenales").insert(payload);

      if (err) throw err;

      setShowForm(false);
      limpiarArchivo();
      limpiarBorrador();
      setConfirmacion(editing ? "Planilla actualizada" : "Planilla guardada");
      setTimeout(() => setConfirmacion(null), 3000);
      cargar();
    } catch (err) {
      const mensaje = err.message || String(err);
      if (/could not find the '(usuario_id|columnas|total_minutos|tipo|excel)' column|column .* does not exist/i.test(mensaje)) {
        setMigracionFaltante(true);
        setError("Falta aplicar la migración 0044_horas_mensuales.sql en Supabase.");
      } else {
        setError(mensaje);
      }
    } finally {
      setEnviando(false);
      setProgreso("");
    }
  }

  async function borrar() {
    if (!confirmarBorrar) return;
    const { error: err } = await supabase.from("horas_quincenales").delete().eq("id", confirmarBorrar.id);
    setConfirmarBorrar(null);
    if (err) {
      setError(err.message);
      return;
    }
    setConfirmacion("Planilla eliminada");
    setTimeout(() => setConfirmacion(null), 3000);
    cargar();
  }

  async function abrirAdjunto(adjunto) {
    try {
      setError(null);
      await abrirArchivoFirmado("horas-quincenales", adjunto);
    } catch (err) {
      setError(err.message);
    }
  }

  function imprimir(carga) {
    setImprimirCarga(carga);
    const tituloOriginal = document.title;
    document.title =
      carga.tipo === "mensual"
        ? `Horas ${nombreMes(carga.desde)}`
        : `Horas ${carga.desde} al ${carga.hasta}`;
    function restaurar() {
      document.title = tituloOriginal;
      window.removeEventListener("afterprint", restaurar);
    }
    window.addEventListener("afterprint", restaurar);
    setTimeout(() => window.print(), 100);
  }

  function exportarExcel(carga) {
    const cols = normalizarColumnas(carga.columnas);
    const detalle = Array.isArray(carga.detalle) ? carga.detalle : [];
    const esc = (v) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    const encabezado = ["Nombre", ...cols.map((c) => c.nombre), "Total"].map((h) => `<th>${esc(h)}</th>`).join("");

    const cuerpo = detalle
      .map((p) => {
        const vals = valoresDe(p);
        const celdas = [
          esc(p.nombre),
          ...cols.map((c, i) =>
            esc(c.tipo === "dias" ? Number(vals[i]) || 0 : fmtMin(vals[i]))
          ),
          esc(fmtMin(totalHorasPersona(p, cols))),
        ];
        return `<tr>${celdas.map((v) => `<td>${v}</td>`).join("")}</tr>`;
      })
      .join("");

    const totales = [
      "TOTAL",
      ...cols.map((c, i) => {
        const total = totalColumnaStored(detalle, i);
        return c.tipo === "dias" ? String(total) : fmtMin(total);
      }),
      fmtMin(Number(carga.total_minutos) || 0),
    ]
      .map((v) => `<td><b>${esc(v)}</b></td>`)
      .join("");

    const titulo =
      carga.tipo === "mensual"
        ? `Recuento de horas mensuales - ${nombreMes(carga.desde)}`
        : `Horas quincenales - ${formatFecha(carga.desde)} al ${formatFecha(carga.hasta)}`;

    const html = `<html><head><meta charset="utf-8" /></head><body>
      <h3>${esc(titulo)}</h3>
      <table border="1"><thead><tr>${encabezado}</tr></thead>
      <tbody>${cuerpo}<tr>${totales}</tr></tbody></table>
    </body></html>`;

    const blob = new Blob(["\ufeff" + html], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `horas-${carga.tipo === "mensual" ? nombreMes(carga.desde) : `${carga.desde}-${carga.hasta}`}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const tituloBoton = tab === "mensual" ? "Nuevo mes" : "Nueva quincena";

  return (
    <>
      <div className="flex items-center justify-between mb-4 gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Clock size={20} color="#F4791E" />
          <div>
            <h1 className="font-display text-3xl font-semibold">Horas</h1>
            <p className="text-sm text-[#6B6558] mt-0.5">Rendición de horas por frente, quincenal y mensual</p>
          </div>
        </div>
        {!soloLectura && (
          <button
            onClick={abrirNuevo}
            className="flex items-center gap-1.5 bg-ink text-paper px-4 py-2 rounded-sm text-sm font-medium hover:bg-[#333731] transition-colors"
          >
            <Plus size={16} /> {tituloBoton}
          </button>
        )}
      </div>

      <div className="flex gap-1 mb-4 border-b border-line">
        {[
          ["quincenal", "Quincenales"],
          ["mensual", "Mensuales"],
        ].map(([valor, etiqueta]) => (
          <button
            key={valor}
            onClick={() => setTab(valor)}
            className={`px-4 py-2 text-sm font-medium -mb-px border-b-2 ${
              tab === valor
                ? "border-[#F4791E] text-ink"
                : "border-transparent text-[#8A8578] hover:text-ink"
            }`}
          >
            {etiqueta}
          </button>
        ))}
      </div>

      {migracionFaltante && (
        <div className="mb-4 border border-[#E0C9A0] bg-[#FBF3E2] rounded-sm px-4 py-3">
          <p className="text-sm font-medium text-[#8A4A16]">
            Falta actualizar la tabla de horas en la base de datos.
          </p>
          <p className="text-xs text-[#6B6558] mt-1">
            Abrí Supabase → SQL Editor, pegá el contenido de{" "}
            <code className="font-mono">supabase/migrations/0044_horas_mensuales.sql</code> y ejecutalo. Después
            recargá esta página.
          </p>
        </div>
      )}

      {error && <p className="text-sm text-red mb-4">Error: {error}</p>}
      {confirmacion && <p className="text-sm text-green mb-4">{confirmacion}</p>}

      {loading ? (
        <p className="text-sm text-[#8A8578]">Cargando...</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {cargasTab.map((c) => {
            const cols = normalizarColumnas(c.columnas);
            const detalle = Array.isArray(c.detalle) ? c.detalle : [];
            const totalMin = Number(c.total_minutos) || 0;
            const esMensual = c.tipo === "mensual";
            return (
              <div key={c.id} className="bg-card border border-line rounded-sm p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold">
                      {esMensual
                        ? nombreMes(c.desde)
                        : `${formatFecha(c.desde)} al ${formatFecha(c.hasta)}`}
                    </h3>
                    <p className="text-xs text-[#6B6558]">{detalle.length} persona(s)</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block font-display text-2xl font-semibold leading-none">
                      {fmtMin(totalMin)}
                    </span>
                    <span className="block text-[10px] uppercase tracking-wide text-[#8A8578] mt-0.5">
                      total computable
                    </span>
                  </div>
                </div>

                {cols.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {cols.map((col, i) => {
                      const total = totalColumnaStored(detalle, i);
                      return (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 bg-[#F2EEE3] border border-[#E4DFD3] rounded-sm px-2 py-0.5 text-[11px] text-[#4A463D]"
                        >
                          <span className="text-[#8A8578]">{col.nombre}</span>
                          <span className="font-medium">
                            {col.tipo === "dias" ? `${total} d` : fmtMin(total)}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                )}

                {c.fecha_entrega && (
                  <p className="text-xs text-[#8A8578] mt-2">Entregado: {formatFecha(c.fecha_entrega)}</p>
                )}
                {c.observaciones && (
                  <p className="text-xs text-[#8A8578] mt-1 whitespace-pre-wrap">{c.observaciones}</p>
                )}

                <div className="mt-3 pt-3 border-t border-[#EFEBE0] flex items-center gap-3 flex-wrap text-sm">
                  <button onClick={() => imprimir(c)} className="flex items-center gap-1 text-[#3B5166] hover:underline">
                    <Printer size={14} /> Imprimir
                  </button>
                  <button
                    onClick={() => exportarExcel(c)}
                    className="flex items-center gap-1 text-[#3B5166] hover:underline"
                  >
                    <Download size={14} /> Excel
                  </button>
                  {!soloLectura && (
                    <button
                      onClick={() => abrirEditar(c)}
                      className="flex items-center gap-1 text-[#3B5166] hover:underline"
                    >
                      <Pencil size={14} /> Editar
                    </button>
                  )}
                  {!soloLectura && (
                    <button
                      onClick={() => setConfirmarBorrar(c)}
                      className="flex items-center gap-1 text-[#8A8578] hover:text-red"
                    >
                      <Trash2 size={14} /> Borrar
                    </button>
                  )}
                </div>

                {(c.archivo?.path || c.archivo?.url || c.excel?.path || c.excel?.url) && (
                  <div className="mt-2 flex items-center gap-3 flex-wrap text-xs">
                    {(c.archivo?.path || c.archivo?.url) && (
                      <button
                        type="button"
                        onClick={() => abrirAdjunto(c.archivo)}
                        className="text-[#8A8578] hover:underline"
                      >
                        Ver planilla
                      </button>
                    )}
                    {(c.excel?.path || c.excel?.url) && (
                      <button
                        type="button"
                        onClick={() => abrirAdjunto(c.excel)}
                        className="text-[#8A8578] hover:underline"
                      >
                        Excel original
                      </button>
                    )}
                  </div>
                )}

                <div className="pt-2 text-xs text-[#8A8578]">
                  {c.usuario_email?.replace("@simonetti.local", "") || "—"}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && cargasTab.length === 0 && !migracionFaltante && (
        <p className="text-center text-sm text-[#8A8578] py-8">
          Aún no hay planillas {tab === "mensual" ? "mensuales" : "quincenales"} cargadas.
        </p>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-card w-full max-w-3xl rounded-sm border border-line shadow-2xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-line">
              <h3 className="font-display text-xl font-semibold">
                {editing ? "Editar planilla" : tipo === "mensual" ? "Nuevo mes" : "Nueva quincena"}
              </h3>
              <button onClick={cerrarFormulario}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={guardar} className="p-5">
              {!editing && (
                <p className="text-[11px] text-[#8A8578] mb-3">
                  {borradorRecuperado
                    ? "Recuperamos la planilla que tenías sin guardar."
                    : "Borrador automático: la planilla queda en este dispositivo hasta que la guardes."}
                </p>
              )}
              <div className="flex gap-1 mb-4">
                {[
                  ["quincenal", "Quincenal"],
                  ["mensual", "Mensual"],
                ].map(([valor, etiqueta]) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => cambiarTipo(valor)}
                    className={`px-3 py-1.5 rounded-sm text-sm font-medium border ${
                      tipo === valor
                        ? "bg-ink text-paper border-ink"
                        : "bg-white text-ink border-line hover:bg-[#F2EEE3]"
                    }`}
                  >
                    {etiqueta}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {tipo === "mensual" ? (
                  <Field label="Mes">
                    <input
                      type="month"
                      className={inputCls}
                      value={mes}
                      onChange={(e) => setMes(e.target.value)}
                      required
                    />
                  </Field>
                ) : (
                  <>
                    <Field label="Desde">
                      <input
                        type="date"
                        className={inputCls}
                        value={desde}
                        onChange={(e) => setDesde(e.target.value)}
                        required
                      />
                    </Field>
                    <Field label="Hasta">
                      <input
                        type="date"
                        className={inputCls}
                        value={hasta}
                        onChange={(e) => setHasta(e.target.value)}
                        required
                      />
                    </Field>
                  </>
                )}
                <Field label="Entrega al jefe">
                  <input
                    type="date"
                    className={inputCls}
                    value={fechaEntrega}
                    onChange={(e) => setFechaEntrega(e.target.value)}
                  />
                </Field>
              </div>

              <div className="border border-line rounded-sm bg-[#F9F7F1] px-3 py-3 mb-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-[#6B6558]">
                    <Sparkles size={13} color="#F4791E" /> Foto de la planilla
                  </span>
                  <button
                    type="button"
                    onClick={() => archivoInputRef.current?.click()}
                    disabled={iaLeyendo}
                    className="flex items-center gap-1.5 border border-line bg-white px-3 py-1.5 rounded-sm text-sm font-medium text-ink hover:bg-[#F2EEE3] disabled:opacity-60"
                  >
                    <ImagePlus size={15} />
                    {archivoNuevo || archivo ? "Cambiar imagen" : "Subir / sacar foto"}
                  </button>
                  <input
                    ref={archivoInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={onFoto}
                  />
                </div>

                <p className="text-[11px] text-[#8A8578] mt-1.5">
                  Subí la planilla que le pasás al jefe. La IA lee los nombres, las columnas por frente, los días
                  trabajados y las horas.
                </p>

                {iaDisponible === false && (
                  <p className="text-xs text-[#8A8578] mt-1">
                    La lectura automática no está configurada. Podés cargar las horas a mano.
                  </p>
                )}

                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Planilla de horas"
                    className="mt-2 max-h-44 w-auto rounded-sm border border-line"
                  />
                )}

                {iaLeyendo && (
                  <p className="flex items-center gap-1.5 text-xs text-[#2E6F9E] mt-2">
                    <Loader2 size={13} className="animate-spin" /> Leyendo la planilla...
                  </p>
                )}

                {iaMensaje && (
                  <p className={`text-xs mt-2 ${iaError ? "text-red" : "text-[#2E6F9E]"}`}>{iaMensaje}</p>
                )}
              </div>

              <div className="border border-line rounded-sm bg-[#F9F7F1] px-3 py-2.5 mb-4 flex items-center justify-between gap-2 flex-wrap">
                <span className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-[#6B6558]">
                  <FileSpreadsheet size={13} color="#3D5A2E" /> Excel (opcional)
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {excelNuevo || excel ? (
                    <span className="text-xs text-[#6B6558] max-w-[220px] truncate">
                      {excelNuevo?.name || excel?.name}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => excelInputRef.current?.click()}
                    className="flex items-center gap-1.5 border border-line bg-white px-3 py-1.5 rounded-sm text-sm font-medium text-ink hover:bg-[#F2EEE3]"
                  >
                    <FileSpreadsheet size={15} /> {excelNuevo || excel ? "Cambiar Excel" : "Adjuntar Excel"}
                  </button>
                  <input
                    ref={excelInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                    className="hidden"
                    onChange={onExcel}
                  />
                </div>
              </div>

              <div className="mb-4">
                <span className="block text-xs uppercase tracking-wide text-[#6B6558] mb-1">
                  Columnas (frentes u obras)
                </span>
                <div className="flex flex-wrap gap-2">
                  {columnas.map((c) => (
                    <div key={c.key} className="flex items-center gap-1 border border-line rounded-sm bg-white px-2 py-1">
                      <input
                        className="bg-transparent text-sm outline-none w-28"
                        value={c.nombre}
                        onChange={(e) => renombrarColumna(c.key, e.target.value)}
                        placeholder="Frente"
                      />
                      <select
                        className="bg-transparent text-[11px] text-[#6B6558] outline-none border-l border-line pl-1"
                        value={c.tipo}
                        onChange={(e) => cambiarTipoColumna(c.key, e.target.value)}
                        title="Tipo de columna"
                      >
                        <option value="horas">Horas</option>
                        <option value="dias">Días</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => quitarColumna(c.key)}
                        className="text-[#8A8578] hover:text-red"
                        title="Quitar columna"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={agregarColumna}
                    className="flex items-center gap-1 text-sm text-[#3B5166] hover:underline px-1"
                  >
                    <Plus size={14} /> Agregar columna
                  </button>
                </div>
              </div>

              <div className="mb-4">
                <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                  <span className="block text-xs uppercase tracking-wide text-[#6B6558]">Personas y horas</span>
                  <span className="text-xs text-[#6B6558]">
                    Total: <span className="font-semibold text-ink">{fmtMin(totalGeneral)}</span>
                  </span>
                </div>

                <div className="overflow-x-auto border border-line rounded-sm">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F2EEE3]">
                        <th className="text-left px-2 py-1.5 font-medium text-[#6B6558] text-xs uppercase tracking-wide min-w-[150px]">
                          Nombre
                        </th>
                        {columnas.map((c) => (
                          <th
                            key={c.key}
                            className="text-center px-2 py-1.5 font-medium text-[#6B6558] text-xs uppercase tracking-wide min-w-[80px]"
                          >
                            {c.nombre || "—"}
                            {c.tipo === "dias" && <span className="block text-[9px] normal-case">días</span>}
                          </th>
                        ))}
                        <th className="text-right px-2 py-1.5 font-medium text-[#6B6558] text-xs uppercase tracking-wide min-w-[70px]">
                          Total
                        </th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {filas.map((f, idx) => (
                        <tr key={idx} className="border-t border-[#EFEBE0]">
                          <td className="px-1 py-1">
                            <input
                              className="w-full bg-transparent px-1 py-1 text-sm outline-none"
                              value={f.nombre}
                              onChange={(e) => actualizarFila(idx, e.target.value)}
                              placeholder="Apellido, Nombre"
                              list="personal-horas"
                            />
                          </td>
                          {columnas.map((c) => (
                            <td key={c.key} className="px-1 py-1">
                              <input
                                className="w-full bg-transparent px-1 py-1 text-sm text-center outline-none"
                                value={f.valores?.[c.key] ?? ""}
                                onChange={(e) => actualizarCelda(idx, c.key, e.target.value)}
                                onBlur={() => normalizarCelda(idx, c)}
                                placeholder={c.tipo === "dias" ? "0" : "0:00"}
                                inputMode="numeric"
                              />
                            </td>
                          ))}
                          <td className="px-2 py-1 text-right font-medium whitespace-nowrap">
                            {fmtMin(
                              columnas.reduce(
                                (a, c) => (c.tipo === "dias" ? a : a + aMinutos(f.valores?.[c.key])),
                                0
                              )
                            )}
                          </td>
                          <td className="px-1 py-1">
                            <button
                              type="button"
                              onClick={() => quitarFila(idx)}
                              className="text-[#8A8578] hover:text-red p-1"
                              title="Quitar persona"
                            >
                              <X size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t-2 border-[#D8D2C4] bg-[#F7F4EC]">
                        <td className="px-2 py-1.5 font-semibold">TOTAL</td>
                        {columnas.map((c) => {
                          const total = filas.reduce(
                            (a, f) =>
                              a +
                              (c.tipo === "dias"
                                ? aDias(f.valores?.[c.key])
                                : aMinutos(f.valores?.[c.key])),
                            0
                          );
                          return (
                            <td key={c.key} className="px-2 py-1.5 text-center font-semibold whitespace-nowrap">
                              {c.tipo === "dias" ? total : fmtMin(total)}
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5 text-right font-semibold whitespace-nowrap">
                          {fmtMin(totalGeneral)}
                        </td>
                        <td />
                      </tr>
                    </tbody>
                  </table>
                </div>

                <datalist id="personal-horas">
                  {personasTodas.map((n, i) => (
                    <option key={i} value={n} />
                  ))}
                </datalist>

                <div className="flex items-center gap-3 flex-wrap pt-2">
                  <button
                    type="button"
                    onClick={agregarFila}
                    className="flex items-center gap-1 text-sm text-[#3B5166] hover:underline"
                  >
                    <Plus size={14} /> Agregar persona
                  </button>
                  <button
                    type="button"
                    onClick={cargarPersonal}
                    className="flex items-center gap-1 text-sm text-[#3B5166] hover:underline"
                  >
                    <Users size={14} /> Cargar personal
                  </button>
                </div>

                <p className="text-[11px] text-[#8A8578] mt-1">
                  Las horas van como H:MM (11:50 son 11 horas y 50 minutos); también podés poner 48 y se toma como
                  48:00. Las columnas marcadas como «Días» se suman aparte y no entran en el total de horas.
                </p>
              </div>

              <Field label="Observaciones (opcional)">
                <textarea
                  className={textareaCls}
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Ej. incluye horas de lluvia del martes..."
                />
              </Field>

              {error && <p className="text-sm text-red mb-3">{error}</p>}
              {progreso && <p className="text-sm text-[#2E6F9E] mb-3">{progreso}</p>}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFEBE0]">
                <button
                  type="button"
                  onClick={cerrarFormulario}
                  className="px-4 py-2 border border-line rounded-sm text-sm hover:bg-[#F2EEE3]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={enviando}
                  className="px-4 py-2 bg-ink text-paper rounded-sm text-sm font-medium hover:bg-[#333731] disabled:opacity-60"
                >
                  {enviando ? "Guardando..." : editing ? "Guardar cambios" : "Guardar planilla"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmarBorrar && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-card w-full max-w-sm rounded-sm border border-line shadow-2xl p-5">
            <h3 className="font-display text-lg font-semibold mb-2">¿Eliminar esta planilla?</h3>
            <p className="text-sm text-[#6B6558] mb-4">
              {confirmarBorrar.tipo === "mensual"
                ? nombreMes(confirmarBorrar.desde)
                : `${formatFecha(confirmarBorrar.desde)} al ${formatFecha(confirmarBorrar.hasta)}`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmarBorrar(null)}
                className="px-4 py-2 border border-line rounded-sm text-sm hover:bg-[#F2EEE3]"
              >
                Cancelar
              </button>
              <button
                onClick={borrar}
                className="px-4 py-2 bg-[#C7522A] text-white rounded-sm text-sm font-medium hover:bg-red"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {imprimirCarga && (
        <DocPrint
          titulo={imprimirCarga.tipo === "mensual" ? "Horas mensuales" : "Horas quincenales"}
          numero={null}
        >
          <style>{`@media print { .hq-no-print { display: none !important; } }`}</style>
          <div
            className="hq-no-print"
            style={{ marginBottom: "12px", display: "flex", gap: "8px", alignItems: "center" }}
          >
            <div style={{ marginLeft: "auto", display: "flex", gap: "8px" }}>
              <button
                onClick={() => window.print()}
                style={{
                  padding: "6px 12px",
                  background: "#1C1F1C",
                  color: "white",
                  borderRadius: "4px",
                  fontSize: "12px",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                Imprimir
              </button>
              <button
                onClick={() => setImprimirCarga(null)}
                style={{
                  padding: "6px 12px",
                  border: "1px solid #D8D2C4",
                  borderRadius: "4px",
                  fontSize: "12px",
                  background: "white",
                  cursor: "pointer",
                }}
              >
                Cerrar
              </button>
            </div>
          </div>

          <DocGrid
            datos={[
              {
                label: imprimirCarga.tipo === "mensual" ? "Mes" : "Período",
                valor:
                  imprimirCarga.tipo === "mensual"
                    ? nombreMes(imprimirCarga.desde)
                    : `${formatFecha(imprimirCarga.desde)} al ${formatFecha(imprimirCarga.hasta)}`,
              },
              { label: "Entrega", valor: formatFecha(imprimirCarga.fecha_entrega) },
              { label: "Registrado por", valor: imprimirCarga.usuario_email || "—" },
            ]}
          />

          <DocTabla
            head={[
              { label: "Nombre" },
              ...normalizarColumnas(imprimirCarga.columnas).map((c) => ({ label: c.nombre, align: "right" })),
              { label: "Total", align: "right" },
            ]}
            pie={
              <tfoot>
                <tr>
                  <td style={{ padding: "8px 10px", fontWeight: 700 }}>TOTAL</td>
                  {normalizarColumnas(imprimirCarga.columnas).map((c, i) => {
                    const total = totalColumnaStored(imprimirCarga.detalle, i);
                    return (
                      <td key={i} style={{ padding: "8px 10px", fontWeight: 700, textAlign: "right" }}>
                        {c.tipo === "dias" ? total : fmtMin(total)}
                      </td>
                    );
                  })}
                  <td style={{ padding: "8px 10px", fontWeight: 700, textAlign: "right" }}>
                    {fmtMin(Number(imprimirCarga.total_minutos) || 0)}
                  </td>
                </tr>
              </tfoot>
            }
          >
            {(Array.isArray(imprimirCarga.detalle) ? imprimirCarga.detalle : []).map((p, i) => {
              const cols = normalizarColumnas(imprimirCarga.columnas);
              const vals = valoresDe(p);
              return (
                <DocFila
                  key={i}
                  zebra={i % 2 === 1}
                  celdas={[
                    { valor: p.nombre },
                    ...cols.map((c, j) => ({
                      valor: c.tipo === "dias" ? Number(vals[j]) || 0 : fmtMin(vals[j]),
                      align: "right",
                    })),
                    { valor: fmtMin(totalHorasPersona(p, cols)), align: "right" },
                  ]}
                />
              );
            })}
          </DocTabla>

          <DocNota label="Observaciones" texto={imprimirCarga.observaciones} />
          <DocFirmas izq="Encargado" der="Recibido por" />
        </DocPrint>
      )}
    </>
  );
}
