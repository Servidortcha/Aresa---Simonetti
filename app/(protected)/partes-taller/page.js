"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { useAuth } from "../../../lib/AuthContext";
import {
  ClipboardList,
  Plus,
  X,
  Pencil,
  Trash2,
  Printer,
  Loader2,
  Sparkles,
  MessageSquare,
  Download,
  Paperclip,
  FileText,
} from "lucide-react";
import { DocPrint, DocGrid, DocTabla, DocFila, DocNota, DocFirmas } from "../../../components/DocPrint";
import { agruparMensajes } from "../../../lib/agruparWhatsapp";

const inputCls =
  "w-full px-3 py-2 bg-white border border-line rounded-sm text-sm text-ink focus:outline-none focus:ring-2 focus:ring-green focus:border-transparent";
const textareaCls = inputCls + " resize-y min-h-[110px]";

function Field({ label, children }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs uppercase tracking-wide text-[#6B6558] mb-1">{label}</span>
      {children}
    </label>
  );
}

function todayISO() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatFecha(fecha) {
  if (!fecha) return "—";
  return new Date(fecha + "T00:00:00").toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function horaDe(fecha) {
  return new Date(fecha).toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Argentina/Cordoba",
  });
}

function nombreSeguro(nombre) {
  return String(nombre || "archivo")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(-80);
}

export default function PartesTallerPage() {
  const { rol, session } = useAuth();
  const router = useRouter();
  const esGestion = rol === "admin" || rol === "subadmin";
  const soloLectura = rol === "supervision";

  const [partes, setPartes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);
  const [migracionFaltante, setMigracionFaltante] = useState(false);

  const [dia, setDia] = useState(todayISO());
  const [mensajes, setMensajes] = useState([]);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [fecha, setFecha] = useState(todayISO());
  const [tareas, setTareas] = useState("");
  const [novedades, setNovedades] = useState("");
  const [personal, setPersonal] = useState([]);
  const [archivos, setArchivos] = useState([]);
  const [archivosNuevos, setArchivosNuevos] = useState([]);
  const [mensajesUsados, setMensajesUsados] = useState([]);
  const [origen, setOrigen] = useState("manual");
  const [enviando, setEnviando] = useState(false);
  const [progreso, setProgreso] = useState("");

  const [iaDisponible, setIaDisponible] = useState(null);
  const [waConfigurado, setWaConfigurado] = useState(null);
  const [iaArmando, setIaArmando] = useState(false);
  const [iaMensaje, setIaMensaje] = useState("");

  const [confirmarBorrar, setConfirmarBorrar] = useState(null);
  const [imprimirParte, setImprimirParte] = useState(null);

  useEffect(() => {
    if (rol && !["admin", "subadmin", "supervision"].includes(rol)) router.replace("/ingreso-egreso");
  }, [rol, router]);

  const cargarMensajes = useCallback(async (fechaDia) => {
    const { data } = await supabase
      .from("whatsapp_mensajes")
      .select("id, telefono, nombre, tipo, texto, transcripcion, fecha, media, parte_id")
      .eq("dia", fechaDia)
      .order("fecha", { ascending: true })
      .limit(200);
    setMensajes(data || []);
  }, []);

  const cargar = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await supabase
      .from("partes_taller")
      .select("*")
      .order("fecha", { ascending: false })
      .limit(120);

    if (err) {
      if (/does not exist|no existe|schema cache/i.test(err.message || "")) {
        setMigracionFaltante(true);
        setError(null);
      } else {
        setError(err.message);
      }
      setPartes([]);
    } else {
      setPartes(data || []);
      setError(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    if (migracionFaltante) return;
    cargarMensajes(dia).catch(() => {});
  }, [dia, cargarMensajes, migracionFaltante]);

  useEffect(() => {
    if (!esGestion) return;
    let activo = true;
    fetch("/api/ai/parte-taller")
      .then((r) => r.json())
      .then((d) => {
        if (!activo) return;
        setIaDisponible(Boolean(d?.disponible));
        setWaConfigurado(Boolean(d?.whatsapp));
      })
      .catch(() => {
        if (activo) setIaDisponible(false);
      });
    return () => {
      activo = false;
    };
  }, [esGestion]);

  function aviso(texto) {
    setConfirmacion(texto);
    setTimeout(() => setConfirmacion(null), 3000);
  }

  function abrirNuevo() {
    setEditing(null);
    setFecha(dia);
    setTareas("");
    setNovedades("");
    setPersonal([]);
    setArchivos([]);
    setArchivosNuevos([]);
    setMensajesUsados([]);
    setOrigen("manual");
    setIaMensaje("");
    setError(null);
    setShowForm(true);
  }

  function abrirEditar(p) {
    setEditing(p);
    setFecha(p.fecha);
    setTareas(p.tareas || "");
    setNovedades(p.novedades || "");
    setPersonal(
      (Array.isArray(p.personal) ? p.personal : []).map((x) => ({
        nombre: x.nombre || "",
        horas: x.horas != null ? String(x.horas) : "",
      }))
    );
    setArchivos(Array.isArray(p.archivos) ? p.archivos : []);
    setArchivosNuevos([]);
    setMensajesUsados(Array.isArray(p.mensajes) ? p.mensajes : []);
    setOrigen(p.origen === "whatsapp" ? "whatsapp" : "manual");
    setIaMensaje("");
    setError(null);
    setShowForm(true);
  }

  async function armarConIA() {
    setIaArmando(true);
    setIaMensaje("");
    setError(null);
    try {
      const {
        data: { session: sesion },
      } = await supabase.auth.getSession();
      if (!sesion?.access_token) throw new Error("Tu sesión venció. Volvé a iniciar sesión.");

      const res = await fetch("/api/ai/parte-taller", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sesion.access_token}`,
        },
        body: JSON.stringify({ fecha: dia }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "No se pudo armar el parte.");

      abrirNuevo();
      setOrigen("whatsapp");
      setTareas(json?.datos?.tareas || "");
      setNovedades(json?.datos?.novedades || "");
      setPersonal(
        (json?.datos?.personal || []).map((p) => ({ nombre: p.nombre, horas: String(p.horas) }))
      );
      setArchivos(Array.isArray(json?.adjuntos) ? json.adjuntos : []);
      setMensajesUsados(Array.isArray(json?.mensajes) ? json.mensajes : []);
      setIaMensaje(
        `Se armó un borrador con ${json.usados} mensaje(s) de WhatsApp del ${formatFecha(dia)}. Revisalo y corregí lo que haga falta antes de guardar.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setIaArmando(false);
    }
  }

  function actualizarPersona(idx, campo, valor) {
    setPersonal((prev) => prev.map((p, i) => (i === idx ? { ...p, [campo]: valor } : p)));
  }

  const [retranscribiendo, setRetranscribiendo] = useState(null);

  // Se borra el reporte completo: todos los mensajes del grupo y sus adjuntos.
  async function borrarGrupo(grupo) {
    const texto = grupo.textos.join(" | ").slice(0, 80);
    const confirma = window.confirm(
      `¿Eliminar ${grupo.mensajes.length > 1 ? `estos ${grupo.mensajes.length} mensajes` : "este mensaje"} de ${grupo.nombre || grupo.telefono}?\n\n${texto}\n\nSe borran también los adjuntos. No se puede deshacer.`
    );
    if (!confirma) return;

    setError(null);
    try {
      const paths = grupo.medias.map((m) => m.path).filter(Boolean);
      if (paths.length) {
        const { error: errStorage } = await supabase.storage.from("whatsapp-media").remove(paths);
        if (errStorage) console.error("No se pudieron borrar adjuntos:", errStorage.message);
      }

      const { error: err } = await supabase.from("whatsapp_mensajes").delete().in("id", grupo.ids);
      if (err) throw err;

      setMensajes((prev) => prev.filter((x) => !grupo.ids.includes(x.id)));
      aviso("Reporte eliminado");
    } catch (err) {
      setError("No se pudo eliminar: " + err.message);
    }
  }

  async function retranscribir(id) {
    setRetranscribiendo(id);
    setError(null);
    try {
      const {
        data: { session: sesion },
      } = await supabase.auth.getSession();
      if (!sesion?.access_token) throw new Error("Tu sesión venció. Volvé a iniciar sesión.");

      const res = await fetch("/api/whatsapp/transcribir", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sesion.access_token}` },
        body: JSON.stringify({ id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "No se pudo transcribir el audio.");

      setMensajes((prev) => prev.map((m) => (m.id === id ? { ...m, transcripcion: json.transcripcion } : m)));
      aviso("Audio transcrito");
    } catch (err) {
      setError(err.message);
    } finally {
      setRetranscribiendo(null);
    }
  }

  async function abrirAdjunto(a) {
    try {
      if (a?.url && !a?.path) {
        window.open(a.url, "_blank", "noopener,noreferrer");
        return;
      }
      const { data, error: err } = await supabase.storage
        .from("whatsapp-media")
        .createSignedUrl(a.path, 3600);
      if (err) throw err;
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError("No se pudo abrir el adjunto: " + err.message);
    }
  }

  async function guardar(e) {
    e.preventDefault();
    if (enviando) return;
    setError(null);

    if (!fecha) {
      setError("Completá la fecha del parte.");
      return;
    }
    if (!tareas.trim() && !novedades.trim()) {
      setError("Escribí al menos las tareas o las novedades del día.");
      return;
    }

    const personalLimpio = personal
      .map((p) => ({ nombre: String(p.nombre || "").trim(), horas: Number(p.horas) }))
      .filter((p) => p.nombre && Number.isFinite(p.horas) && p.horas > 0)
      .map((p) => ({ nombre: p.nombre, horas: Math.round(p.horas * 100) / 100 }));

    setEnviando(true);
    try {
      let archivosFinales = [...archivos];
      if (archivosNuevos.length) {
        setProgreso("Subiendo adjuntos...");
        for (const file of archivosNuevos) {
          const path = `${fecha}/manual-${Date.now()}-${nombreSeguro(file.name)}`;
          const { error: errSubida } = await supabase.storage
            .from("whatsapp-media")
            .upload(path, file, { upsert: false });
          if (errSubida) throw new Error("Error al subir " + file.name + ": " + errSubida.message);
          archivosFinales.push({ name: file.name, path, mime: file.type || "" });
        }
      }

      setProgreso("Guardando...");
      const payload = {
        fecha,
        tareas: tareas.trim() || null,
        novedades: novedades.trim() || null,
        personal: personalLimpio.length ? personalLimpio : null,
        archivos: archivosFinales.length ? archivosFinales : null,
        origen,
        mensajes: mensajesUsados.length ? mensajesUsados : null,
      };

      let parteId = editing?.id || null;
      if (editing) {
        const { error: err } = await supabase.from("partes_taller").update(payload).eq("id", editing.id);
        if (err) throw err;
      } else {
        const { data, error: err } = await supabase
          .from("partes_taller")
          .insert({ ...payload, usuario_email: session?.user?.email || null, usuario_id: session?.user?.id || null })
          .select("id");
        if (err) throw err;
        parteId = data?.[0]?.id || null;
      }

      // Los mensajes usados quedan vinculados para no compilarlos dos veces.
      if (parteId && mensajesUsados.length) {
        await supabase
          .from("whatsapp_mensajes")
          .update({ parte_id: parteId, procesado: true })
          .in("id", mensajesUsados);
      }

      setShowForm(false);
      setArchivosNuevos([]);
      aviso(editing ? "Parte actualizado" : "Parte guardado");
      await cargar();
      await cargarMensajes(dia);
    } catch (err) {
      const msg = err.message || String(err);
      if (/partes_taller|whatsapp_mensajes|whatsapp-media/i.test(msg)) {
        setMigracionFaltante(true);
        setError(msg + " — revisá que esté aplicada la migración 0047_partes_taller_whatsapp.sql.");
      } else {
        setError(msg);
      }
    } finally {
      setEnviando(false);
      setProgreso("");
    }
  }

  async function borrar() {
    if (!confirmarBorrar) return;
    const { error: err } = await supabase.from("partes_taller").delete().eq("id", confirmarBorrar.id);
    setConfirmarBorrar(null);
    if (err) {
      setError(err.message);
      return;
    }
    aviso("Parte eliminado");
    cargar();
    cargarMensajes(dia);
  }

  function imprimir(p) {
    setImprimirParte(p);
    const tituloOriginal = document.title;
    document.title = `Parte-Taller-${p.fecha}`;
    function restaurar() {
      document.title = tituloOriginal;
      window.removeEventListener("afterprint", restaurar);
    }
    window.addEventListener("afterprint", restaurar);
    setTimeout(() => window.print(), 100);
  }

  async function exportarExcel() {
    const XLSX = await import("xlsx");
    const filas = partes.map((p) => ({
      Fecha: formatFecha(p.fecha),
      Origen: p.origen === "whatsapp" ? "WhatsApp" : "Manual",
      Tareas: p.tareas || "",
      Novedades: p.novedades || "",
      Personal: (Array.isArray(p.personal) ? p.personal : [])
        .map((x) => `${x.nombre} (${x.horas} h)`)
        .join("; "),
      "Horas totales": (Array.isArray(p.personal) ? p.personal : []).reduce(
        (acc, x) => acc + (Number(x.horas) || 0),
        0
      ),
      Adjuntos: (Array.isArray(p.archivos) ? p.archivos : []).map((a) => a.name).join(", "),
      Usuario: p.usuario_email || "",
    }));
    const hoja = XLSX.utils.json_to_sheet(filas);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Partes Taller");
    XLSX.writeFile(libro, `partes-taller-${todayISO()}.xlsx`);
  }

  const pendientes = mensajes.filter((m) => !m.parte_id);
  const conTexto = pendientes.filter((m) => (m.texto || m.transcripcion || "").trim());
  const grupos = useMemo(() => agruparMensajes(mensajes), [mensajes]);

  return (
    <>
      <div className="flex items-center justify-between mb-4 gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <ClipboardList size={20} color="#F4791E" />
          <div>
            <h1 className="font-display text-3xl font-semibold">Partes diarios del Taller</h1>
            <p className="text-sm text-[#6B6558] mt-0.5">
              Se cargan a mano o se arman solos con los WhatsApp de los encargados
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={exportarExcel}
            className="flex items-center gap-1.5 bg-white border border-line text-ink px-4 py-2 rounded-sm text-sm font-medium hover:bg-[#F2EEE3]"
          >
            <Download size={16} /> Excel
          </button>
          {!soloLectura && (
            <button
              onClick={abrirNuevo}
              className="flex items-center gap-1.5 bg-ink text-paper px-4 py-2 rounded-sm text-sm font-medium hover:bg-[#333731]"
            >
              <Plus size={16} /> Nuevo parte
            </button>
          )}
        </div>
      </div>

      {migracionFaltante && (
        <div className="mb-4 border border-[#E0C9A0] bg-[#FBF3E2] rounded-sm px-4 py-3">
          <p className="text-sm font-medium text-[#8A4A16]">Falta crear las tablas en la base de datos.</p>
          <p className="text-xs text-[#6B6558] mt-1">
            Abrí Supabase → SQL Editor, pegá el contenido de{" "}
            <code className="font-mono">supabase/migrations/0047_partes_taller_whatsapp.sql</code> y ejecutalo.
            Después recargá esta página.
          </p>
        </div>
      )}

      {error && <p className="text-sm text-red mb-4">Error: {error}</p>}
      {confirmacion && <p className="text-sm text-green mb-4">{confirmacion}</p>}

      {/* Buzón de WhatsApp del día */}
      <div className="bg-card border border-line rounded-sm p-4 mb-5">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
          <span className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-[#6B6558]">
            <MessageSquare size={14} color="#3D5A2E" /> WhatsApp de los encargados
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="date"
              className={inputCls + " !w-auto"}
              value={dia}
              onChange={(e) => setDia(e.target.value)}
            />
            {!soloLectura && (
              <button
                onClick={armarConIA}
                disabled={iaArmando || iaDisponible === false}
                className="flex items-center gap-1.5 bg-ink text-paper px-3 py-2 rounded-sm text-sm font-medium hover:bg-[#333731] disabled:opacity-60"
              >
                {iaArmando ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                {iaArmando ? "Armando parte..." : "Armar parte con IA"}
              </button>
            )}
          </div>
        </div>

        {waConfigurado === false && (
          <p className="text-xs text-[#8A4A16] mb-2">
            WhatsApp todavía no está conectado: faltan <code>WHATSAPP_TOKEN</code> y{" "}
            <code>WHATSAPP_PHONE_NUMBER_ID</code> en el servidor, y configurar el webhook en Meta. Mientras
            tanto podés cargar los partes a mano.
          </p>
        )}
        {iaDisponible === false && (
          <p className="text-xs text-[#8A8578] mb-2">
            La IA no está configurada en el servidor; la carga manual sigue funcionando.
          </p>
        )}

        <p className="text-xs text-[#8A8578] mb-2">
          {grupos.length} reporte(s) del {formatFecha(dia)} ({mensajes.length} mensaje(s)) · {pendientes.length}{" "}
          sin usar en un parte · {conTexto.length} con texto para la IA
        </p>

        {mensajes.length === 0 ? (
          <p className="text-sm text-[#8A8578]">No llegaron mensajes en esa fecha.</p>
        ) : (
          <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {grupos.map((g) => (
              <li key={g.id} className="bg-[#F7F4EC] rounded-sm px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#8A8578]">
                  <span className="font-medium text-[#4A463D]">{g.nombre || g.telefono}</span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span>
                      {horaDe(g.fecha)}
                      {g.mensajes.length > 1 ? ` · ${g.mensajes.length} mensajes juntos` : ""}
                      {g.cantidadFotos > 0 ? ` · ${g.cantidadFotos} foto(s)` : ""}
                      {g.usado ? " · ya usado" : ""}
                    </span>
                    {!soloLectura && (
                      <button
                        onClick={() => borrarGrupo(g)}
                        className="text-[#8A8578] hover:text-red"
                        title="Eliminar reporte"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </span>
                </div>

                {g.textos.map((t, i) => (
                  <p key={i} className="text-[#4A463D] mt-0.5 whitespace-pre-wrap">
                    {t}
                  </p>
                ))}

                {g.audiosSinTranscribir.length > 0 && (
                  <p className="text-xs text-[#8A8578] mt-1">
                    Audio sin transcribir.{" "}
                    {!soloLectura && (
                      <button
                        onClick={() => retranscribir(g.audiosSinTranscribir[0].id)}
                        disabled={retranscribiendo === g.audiosSinTranscribir[0].id}
                        className="text-[#3B5166] hover:underline disabled:opacity-60"
                      >
                        {retranscribiendo === g.audiosSinTranscribir[0].id
                          ? "Transcribiendo..."
                          : "Reintentar transcripción"}
                      </button>
                    )}
                  </p>
                )}

                <div className="flex flex-wrap gap-3 mt-1">
                  {g.medias.map((media, i) => (
                    <button
                      key={i}
                      onClick={() => abrirAdjunto(media)}
                      className="flex items-center gap-1 text-xs text-[#3B5166] hover:underline"
                    >
                      <Paperclip size={12} /> {media.name || "Ver adjunto"}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Historial */}
      <h2 className="font-display text-xl font-semibold text-ink mb-3">Historial</h2>
      {loading ? (
        <p className="text-sm text-[#8A8578]">Cargando...</p>
      ) : partes.length === 0 ? (
        <p className="text-center text-sm text-[#8A8578] py-8">Aún no hay partes del taller cargados.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {partes.map((p) => {
            const horasTotal = (Array.isArray(p.personal) ? p.personal : []).reduce(
              (acc, x) => acc + (Number(x.horas) || 0),
              0
            );
            return (
              <div key={p.id} className="bg-card border border-line rounded-sm p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold">{formatFecha(p.fecha)}</h3>
                    <p className="text-xs text-[#6B6558]">
                      {p.origen === "whatsapp" ? "Armado con WhatsApp + IA" : "Cargado a mano"}
                      {p.usuario_email ? ` · ${p.usuario_email.replace("@simonetti.local", "")}` : ""}
                    </p>
                  </div>
                  {horasTotal > 0 && (
                    <span className="text-sm font-mono text-[#4A463D] shrink-0">{horasTotal} h</span>
                  )}
                </div>

                {p.tareas && <p className="text-sm text-[#4A463D] mt-2 whitespace-pre-wrap">{p.tareas}</p>}
                {p.novedades && (
                  <p className="text-xs text-[#8A4A16] mt-2 whitespace-pre-wrap">
                    <b>Novedades:</b> {p.novedades}
                  </p>
                )}

                {(Array.isArray(p.archivos) ? p.archivos : []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {p.archivos.map((a, i) => (
                      <button
                        key={i}
                        onClick={() => abrirAdjunto(a)}
                        className="flex items-center gap-1 text-xs text-[#3B5166] hover:underline"
                      >
                        <FileText size={12} /> {a.name || "Adjunto"}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-3 pt-3 border-t border-[#EFEBE0] flex items-center gap-3 flex-wrap text-sm">
                  <button
                    onClick={() => imprimir(p)}
                    className="flex items-center gap-1 text-[#3B5166] hover:underline"
                  >
                    <Printer size={14} /> Imprimir
                  </button>
                  {!soloLectura && (
                    <button
                      onClick={() => abrirEditar(p)}
                      className="flex items-center gap-1 text-[#3B5166] hover:underline"
                    >
                      <Pencil size={14} /> Editar
                    </button>
                  )}
                  {!soloLectura && (
                    <button
                      onClick={() => setConfirmarBorrar(p)}
                      className="flex items-center gap-1 text-[#8A8578] hover:text-red"
                    >
                      <Trash2 size={14} /> Borrar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Formulario */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-card w-full max-w-2xl rounded-sm border border-line shadow-2xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-line">
              <h3 className="font-display text-xl font-semibold">
                {editing ? "Editar parte" : "Nuevo parte del taller"}
              </h3>
              <button onClick={() => setShowForm(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={guardar} className="p-5">
              {origen === "whatsapp" && (
                <p className="text-xs text-[#2E6F9E] mb-3">
                  Borrador armado con IA a partir de {mensajesUsados.length} mensaje(s) de WhatsApp. Nada se
                  guarda hasta que confirmes.
                </p>
              )}
              {iaMensaje && <p className="text-xs text-[#2E6F9E] mb-3">{iaMensaje}</p>}

              <Field label="Fecha">
                <input
                  type="date"
                  className={inputCls}
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  required
                />
              </Field>

              <Field label="Tareas realizadas">
                <textarea
                  className={textareaCls}
                  value={tareas}
                  onChange={(e) => setTareas(e.target.value)}
                  placeholder="- Se cortaron 12 placas de 3 mm para Bunge&#10;- Se armó la estructura del portón..."
                />
              </Field>

              <Field label="Novedades (opcional)">
                <textarea
                  className={textareaCls + " !min-h-[70px]"}
                  value={novedades}
                  onChange={(e) => setNovedades(e.target.value)}
                  placeholder="Faltantes, roturas, demoras, pedidos..."
                />
              </Field>

              <div className="mb-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="block text-xs uppercase tracking-wide text-[#6B6558]">Personal y horas</span>
                  <span className="text-xs text-[#6B6558]">
                    Total:{" "}
                    <b className="text-ink">
                      {personal.reduce((acc, p) => acc + (Number(p.horas) || 0), 0)} h
                    </b>
                  </span>
                </div>
                {personal.map((p, idx) => (
                  <div key={idx} className="flex items-center gap-2 mb-1.5">
                    <input
                      className={inputCls}
                      value={p.nombre}
                      onChange={(e) => actualizarPersona(idx, "nombre", e.target.value)}
                      placeholder="Nombre y apellido"
                    />
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      className={inputCls + " !w-24"}
                      value={p.horas}
                      onChange={(e) => actualizarPersona(idx, "horas", e.target.value)}
                      placeholder="Horas"
                    />
                    <button
                      type="button"
                      onClick={() => setPersonal((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#8A8578] hover:text-red shrink-0"
                      title="Quitar"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setPersonal((prev) => [...prev, { nombre: "", horas: "" }])}
                  className="flex items-center gap-1 text-sm text-[#3B5166] hover:underline mt-1"
                >
                  <Plus size={14} /> Agregar persona
                </button>
              </div>

              <Field label="Adjuntos">
                {archivos.length > 0 && (
                  <ul className="mb-2 space-y-1">
                    {archivos.map((a, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between bg-[#F2EEE3] rounded-sm px-2.5 py-1.5 text-xs text-[#4A463D]"
                      >
                        <button
                          type="button"
                          onClick={() => abrirAdjunto(a)}
                          className="truncate pr-2 hover:underline text-left"
                        >
                          {a.name || "Adjunto"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setArchivos((prev) => prev.filter((_, j) => j !== i))}
                          className="text-[#8A8578] hover:text-red shrink-0"
                        >
                          <X size={13} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <label className="flex items-center gap-2 border border-dashed border-line rounded-sm px-3 py-2.5 text-sm text-[#6B6558] cursor-pointer hover:bg-[#F2EEE3]">
                  <Paperclip size={15} />
                  {archivosNuevos.length ? `${archivosNuevos.length} archivo(s) nuevo(s)` : "Agregar fotos o archivos"}
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      setArchivosNuevos((prev) => [...prev, ...Array.from(e.target.files || [])]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </Field>

              {error && <p className="text-sm text-red mb-3">{error}</p>}
              {progreso && <p className="text-sm text-[#2E6F9E] mb-3">{progreso}</p>}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFEBE0]">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 border border-line rounded-sm text-sm hover:bg-[#F2EEE3]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={enviando}
                  className="px-4 py-2 bg-ink text-paper rounded-sm text-sm font-medium hover:bg-[#333731] disabled:opacity-60"
                >
                  {enviando ? "Guardando..." : editing ? "Guardar cambios" : "Guardar parte"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmarBorrar && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-card w-full max-w-sm rounded-sm border border-line shadow-2xl p-5">
            <h3 className="font-display text-lg font-semibold mb-2">¿Eliminar este parte?</h3>
            <p className="text-sm text-[#6B6558] mb-4">{formatFecha(confirmarBorrar.fecha)}</p>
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

      {imprimirParte && (
        <DocPrint titulo="Parte diario del Taller" numero={null}>
          <DocGrid
            datos={[
              { label: "Fecha", valor: formatFecha(imprimirParte.fecha) },
              {
                label: "Origen",
                valor: imprimirParte.origen === "whatsapp" ? "WhatsApp + IA" : "Carga manual",
              },
              { label: "Registrado por", valor: imprimirParte.usuario_email || "—" },
            ]}
          />
          <DocNota label="Tareas realizadas" texto={imprimirParte.tareas} />
          <DocNota label="Novedades" texto={imprimirParte.novedades} />

          {(Array.isArray(imprimirParte.personal) ? imprimirParte.personal : []).length > 0 && (
            <DocTabla head={[{ label: "Personal" }, { label: "Horas", align: "right" }]}>
              {imprimirParte.personal.map((x, i) => (
                <DocFila
                  key={i}
                  zebra={i % 2 === 1}
                  celdas={[{ valor: x.nombre }, { valor: `${x.horas} h`, align: "right" }]}
                />
              ))}
            </DocTabla>
          )}

          <DocFirmas izq="Encargado de taller" der="Recibido por" />
        </DocPrint>
      )}
    </>
  );
}
