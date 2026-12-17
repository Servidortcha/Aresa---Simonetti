"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { useAuth } from "../../../lib/AuthContext";
import { ClipboardList, Plus, X, Pencil, Trash2, Paperclip, FileText, Printer, ShieldCheck, ChevronDown, Mic, Square, Sparkles, Loader2, Check, MessageSquare } from "lucide-react";
import { DocPrint, DocGrid, DocTabla, DocFila, DocNota } from "../../../components/DocPrint";
import { useBorrador } from "../../../lib/useBorrador";
import { useListaInfinita } from "../../../lib/useListaInfinita";
import { agruparMensajes } from "../../../lib/agruparWhatsapp";
import { guardarCache, leerCache } from "../../../lib/offline/cacheLocal";
import { encolar, escucharSincronizada } from "../../../lib/offline/cola";
import CarruselFotos from "../../../components/CarruselFotos";

const inputCls = "w-full px-3 py-2 bg-white border border-line rounded-sm text-sm text-ink focus:outline-none focus:ring-2 focus:ring-green focus:border-transparent";
const textareaCls = inputCls + " resize-y min-h-[90px]";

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

function formatFecha(fecha) {
  return new Date(fecha + "T00:00:00").toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function PartesDiariosPage() {
  const { rol, session } = useAuth();
  const router = useRouter();
  const esAdmin = rol === "admin";
  const esSupervision = rol === "supervision";
  const esGestion = esAdmin || rol === "subadmin";
  const soloLectura = esSupervision;

  const [frentes, setFrentes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [frenteId, setFrenteId] = useState("");
  const [fecha, setFecha] = useState(todayISO());
  const [tareas, setTareas] = useState("");
  const [novedades, setNovedades] = useState("");
  const [numeroParte, setNumeroParte] = useState("");
  const [horas, setHoras] = useState([]);
  const [personasPorFrente, setPersonasPorFrente] = useState({});
  const [archivosSeleccionados, setArchivosSeleccionados] = useState([]);
  const [archivosActuales, setArchivosActuales] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [progreso, setProgreso] = useState("");
  const [confirmarBorrar, setConfirmarBorrar] = useState(null);
  const [filtroFrente, setFiltroFrente] = useState("todos");
  const [imprimirParte, setImprimirParte] = useState(null);
  const [imprimirConImagenes, setImprimirConImagenes] = useState(true);
  const [carrusel, setCarrusel] = useState(null);
  const [accesos, setAccesos] = useState([]);
  const [accesoEmail, setAccesoEmail] = useState("");
  const [accesoFrente, setAccesoFrente] = useState("");
  const [guardandoAcceso, setGuardandoAcceso] = useState(false);
  const [mostrarAccesos, setMostrarAccesos] = useState(false);

  // Dictado del parte por audio con IA
  const [iaDisponible, setIaDisponible] = useState(null);
  const [grabando, setGrabando] = useState(false);
  const [pidiendoPermiso, setPidiendoPermiso] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioInfo, setAudioInfo] = useState(null);
  const [iaLeyendo, setIaLeyendo] = useState(false);
  const [iaResultado, setIaResultado] = useState(null);
  const [iaError, setIaError] = useState(null);
  const mediaRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const audioUrlRef = useRef(null);
  const ultimoAudioRef = useRef(null);

  // Borrador local del parte nuevo: si se corta la señal o se cierra la
  // página, al volver se recupera lo escrito. No aplica a partes en edición.
  const datosBorrador = useMemo(
    () => ({ frenteId, fecha, tareas, novedades, numeroParte, horas }),
    [frenteId, fecha, tareas, novedades, numeroParte, horas]
  );
  const { recuperado: borradorRecuperado, limpiarBorrador } = useBorrador(
    `borrador:parte:${session?.user?.id || "anon"}`,
    datosBorrador,
    {
      habilitado: showForm && !editing,
      onRestaurar: (d) => {
        if (d.frenteId) setFrenteId(d.frenteId);
        if (d.fecha) setFecha(d.fecha);
        setTareas(d.tareas || "");
        setNovedades(d.novedades || "");
        setNumeroParte(d.numeroParte || "");
        if (Array.isArray(d.horas) && d.horas.length) setHoras(d.horas);
      },
    }
  );

  useEffect(() => {
    if (rol && rol !== "admin" && rol !== "encargado" && rol !== "supervision" && rol !== "subadmin") router.replace("/ingreso-egreso");
  }, [rol, router]);

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (soloLectura) return;
    let activo = true;
    fetch("/api/ai/parte")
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
      clearInterval(timerRef.current);
      const rec = mediaRef.current;
      if (rec && rec.state !== "inactive") {
        rec.onstop = () => {
          try {
            rec.stream.getTracks().forEach((t) => t.stop());
          } catch {
            // sin acción
          }
        };
        try {
          rec.stop();
        } catch {
          // sin acción
        }
      }
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (grabando && segundos >= 180) detenerGrabacion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grabando, segundos]);

  const frentesVisibles = useMemo(
    () => (esGestion || esSupervision ? frentes : frentes.filter((f) => f.encargado_user_id === session?.user?.id)),
    [frentes, esGestion, esSupervision, session]
  );

  async function cargar() {
    setLoading(true);
    const [{ data: f, error: ef }, { data: fp, error: efp }] = await Promise.all([
      supabase.from("frentes_trabajo").select("id, nombre, encargado_user_id").order("nombre"),
      supabase.from("frente_personas").select("frente_id, nombre"),
    ]);
    if (ef || !f) {
      // Sin red: usamos la última copia guardada en el dispositivo.
      const guardados = leerCache("frentes");
      if (guardados) setFrentes(guardados);
      else setError("Error al cargar frentes: " + (ef?.message || "sin datos"));
    } else {
      guardarCache("frentes", f);
      setFrentes(f || []);
    }
    if (efp || !fp) {
      const guardadas = leerCache("personas:frentes");
      if (guardadas) setPersonasPorFrente(guardadas);
      else if (efp) setError("Error al cargar personas: " + efp.message);
    } else {
      const map = {};
      (fp || []).forEach((x) => {
        if (!map[x.frente_id]) map[x.frente_id] = [];
        map[x.frente_id].push(x.nombre);
      });
      guardarCache("personas:frentes", map);
      setPersonasPorFrente(map);
    }
    setLoading(false);
  }

  // Los partes viajan de a 12, filtrados por frente en el servidor.
  function construirConsulta() {
    let q = supabase
      .from("partes_diarios")
      .select("*", { count: "exact" })
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false });

    if (filtroFrente !== "todos") {
      q = q.eq("frente_id", filtroFrente);
    } else {
      const ids = frentesVisibles.map((f) => f.id);
      if (!ids.length) q = q.eq("frente_id", "00000000-0000-0000-0000-000000000000");
      else q = q.in("frente_id", ids);
    }
    return q;
  }

  const {
    filas: partesFiltradas,
    total: totalPartes,
    cargando: cargandoPartes,
    error: errorLista,
    cargandoMas,
    cargarMas,
    hayMas,
    recargar,
  } = useListaInfinita({
    construirConsulta,
    porPagina: 12,
    dependencias: [filtroFrente, frentesVisibles],
  });

  // Cuando la cola sube partes guardados sin conexión, refrescamos la lista.
  const recargarRef = useRef(recargar);
  recargarRef.current = recargar;
  useEffect(() => {
    const alSubir = () => recargarRef.current();
    window.addEventListener("cola:sincronizada", alSubir);
    return () => window.removeEventListener("cola:sincronizada", alSubir);
  }, []);

  const nombreFrente = useMemo(() => {
    const map = {};
    frentes.forEach((f) => (map[f.id] = f.nombre));
    return map;
  }, [frentes]);

  const esBunge = useMemo(
    () => (nombreFrente[frenteId] || "").trim().toLowerCase() === "bunge tancacha",
    [nombreFrente, frenteId]
  );

  function horasIniciales(frenteIdSel) {
    return (personasPorFrente[frenteIdSel] || []).map((nombre) => ({ nombre, horas: "" }));
  }

  function limpiarAudio() {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    ultimoAudioRef.current = null;
    setAudioUrl(null);
    setAudioInfo(null);
    setIaResultado(null);
    setIaError(null);
  }

  function detenerGrabacion(descartar) {
    const tirar = descartar === true;
    clearInterval(timerRef.current);
    timerRef.current = null;
    setGrabando(false);
    const rec = mediaRef.current;
    if (rec && rec.state !== "inactive") {
      if (tirar) {
        // Al cerrar el formulario no mandamos el audio a la IA.
        rec.onstop = () => {
          try {
            rec.stream.getTracks().forEach((t) => t.stop());
          } catch {
            // sin acción
          }
        };
      }
      try {
        rec.stop();
      } catch {
        // sin acción
      }
    }
  }

  // Pide el micrófono con tiempo límite. Si el navegador no muestra el cartel
  // de permiso, getUserMedia queda esperando para siempre y el usuario ve que
  // "no pasa nada". A los 20 s cortamos y explicamos qué hacer.
  function pedirMicrofono(ms) {
    return new Promise((resolve, reject) => {
      let vencido = false;
      const timer = setTimeout(() => {
        vencido = true;
        const e = new Error("timeout");
        e.name = "TimeoutPermiso";
        reject(e);
      }, ms);

      navigator.mediaDevices.getUserMedia({ audio: true }).then(
        (stream) => {
          clearTimeout(timer);
          if (vencido) {
            // Llegó tarde: apagamos el micrófono para no dejarlo prendido.
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          resolve(stream);
        },
        (err) => {
          clearTimeout(timer);
          if (!vencido) reject(err);
        }
      );
    });
  }

  async function empezarGrabacion() {
    if (grabando || pidiendoPermiso) return;
    limpiarAudio();
    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setIaError(
        "Este navegador no permite grabar audio. Usá «Subir audio» con un archivo grabado desde la app de grabación del teléfono."
      );
      return;
    }

    setPidiendoPermiso(true);
    let stream = null;
    try {
      // Se llama directo desde el toque del botón: si esperamos otra promesa
      // antes, algunos navegadores pierden el gesto y no muestran el permiso.
      stream = await pedirMicrofono(20000);
    } catch (err) {
      setPidiendoPermiso(false);
      const nombre = String(err?.name || "");
      if (nombre === "TimeoutPermiso") {
        setIaError(
          "No apareció el cartel para permitir el micrófono. Revisá en Android: Ajustes → Aplicaciones → Chrome → Permisos → Micrófono → Permitir. O usá «Subir audio» con un archivo grabado desde la app del teléfono."
        );
      } else if (nombre === "NotAllowedError" || nombre === "PermissionDeniedError" || nombre === "SecurityError") {
        setIaError(
          "El navegador bloqueó el micrófono. Tocá el candado (o los tres puntos) al lado de la dirección → Permisos → Micrófono → Permitir, recargá la página y volvé a intentar. También podés usar «Subir audio»."
        );
      } else if (nombre === "NotFoundError" || nombre === "DevicesNotFoundError") {
        setIaError("No se encontró un micrófono en este dispositivo. Usá «Subir audio».");
      } else if (nombre === "NotReadableError" || nombre === "TrackStartError") {
        setIaError("El micrófono está siendo usado por otra aplicación. Cerrala y probá de nuevo.");
      } else if (nombre === "AbortError") {
        setIaError("La grabación se interrumpió. Probá de nuevo.");
      } else {
        setIaError(
          `No se pudo acceder al micrófono${nombre ? ` (${nombre})` : ""}. Podés usar «Subir audio» mientras tanto.`
        );
      }
      return;
    }

    setPidiendoPermiso(false);

    try {
      const preferidos = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const mime = preferidos.find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];

      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const tipo = (rec.mimeType || mime || "audio/webm").split(";")[0];
        const blob = new Blob(chunksRef.current, { type: tipo });
        chunksRef.current = [];
        if (!blob.size) {
          setIaError("No se grabó audio. Probá de nuevo.");
          return;
        }
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;
        setAudioUrl(url);
        setAudioInfo({
          nombre: "Grabación del navegador",
          peso: `${Math.max(1, Math.round(blob.size / 1024))} KB`,
        });
        leerAudio(blob);
      };

      rec.start();
      mediaRef.current = rec;
      setGrabando(true);
      setSegundos(0);
      timerRef.current = setInterval(() => setSegundos((s) => s + 1), 1000);
    } catch (err) {
      console.error("Error al iniciar la grabación:", err);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      setIaError(
        `No se pudo iniciar la grabación${err?.message ? ` (${err.message})` : ""}. Podés usar «Subir audio» mientras tanto.`
      );
    }
  }

  function extensionAudio(blob) {
    const t = String(blob?.type || "").toLowerCase();
    if (t.includes("mp4") || t.includes("m4a")) return "m4a";
    if (t.includes("ogg")) return "ogg";
    if (t.includes("mpeg") || t.includes("mp3")) return "mp3";
    if (t.includes("wav")) return "wav";
    if (t.includes("3gpp")) return "3gp";
    if (t.includes("amr")) return "amr";
    if (t.includes("aac")) return "aac";
    if (t.includes("flac")) return "flac";
    return "webm";
  }

  async function leerAudio(blob) {
    setIaLeyendo(true);
    setIaError(null);
    setIaResultado(null);
    ultimoAudioRef.current = blob;

    // Si la función del servidor se cuelga, cortamos a los 100 s y avisamos,
    // así el usuario nunca queda mirando un spinner eterno.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 100000);

    try {
      const {
        data: { session: sesionActual },
      } = await supabase.auth.getSession();
      if (!sesionActual?.access_token) throw new Error("Tu sesión venció. Volvé a iniciar sesión.");

      const ext = extensionAudio(blob);
      const fd = new FormData();
      fd.append("archivo", blob, `parte.${ext}`);

      const res = await fetch("/api/ai/parte", {
        method: "POST",
        headers: { Authorization: `Bearer ${sesionActual.access_token}` },
        body: fd,
        signal: controller.signal,
      });

      const textoResp = await res.text();
      let json = {};
      try {
        json = textoResp ? JSON.parse(textoResp) : {};
      } catch {
        json = {};
      }

      if (!res.ok) {
        if (res.status === 413) {
          throw new Error("El audio es muy grande para el servidor. Grabá uno más corto (menos de 4 MB).");
        }
        throw new Error(json?.error || `El servidor no pudo procesar el audio (HTTP ${res.status}).`);
      }

      if (!json?.datos) throw new Error("La IA no devolvió datos. Probá de nuevo.");

      setIaResultado({
        tareas: json.datos.tareas || "",
        novedades: json.datos.novedades || "",
      });
    } catch (err) {
      console.error("Error al leer el audio del parte:", err);
      if (err?.name === "AbortError") {
        setIaError("La lectura tardó demasiado. Probá con un audio más corto o de nuevo en unos segundos.");
      } else if (err instanceof TypeError) {
        setIaError("No se pudo conectar con el servidor. Revisá la conexión e intentá de nuevo.");
      } else {
        setIaError(err?.message || "No se pudo interpretar el audio.");
      }
    } finally {
      clearTimeout(timeout);
      setIaLeyendo(false);
    }
  }

  function onAudioFile(e) {
    const file = e.target.files?.[0] || null;
    e.target.value = "";
    if (!file) return;
    limpiarAudio();
    if (!file.size) {
      setIaError("El archivo está vacío o no se pudo leer. Probá con otro audio.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setIaError(
        `El audio pesa ${(file.size / (1024 * 1024)).toFixed(1)} MB y el límite es 4 MB. Grabá uno más corto.`
      );
      return;
    }
    setAudioInfo({
      nombre: file.name || "audio",
      peso: `${Math.max(1, Math.round(file.size / 1024))} KB`,
    });
    const url = URL.createObjectURL(file);
    audioUrlRef.current = url;
    setAudioUrl(url);
    leerAudio(file);
  }

  function aplicarResultado(modo) {
    if (!iaResultado) return;
    const { tareas: t, novedades: n } = iaResultado;
    if (t) setTareas((prev) => (modo === "agregar" && prev.trim() ? `${prev.trim()}\n${t}` : t));
    if (n) setNovedades((prev) => (modo === "agregar" && prev.trim() ? `${prev.trim()}\n${n}` : n));
    limpiarAudio();
  }

  function cerrarFormulario() {
    detenerGrabacion(true);
    setPidiendoPermiso(false);
    limpiarAudio();
    setShowForm(false);
  }

  function abrirNuevo() {
    if (frentesVisibles.length === 0) {
      setError(esAdmin ? "No hay frentes cargados. Creá uno en Organigrama." : "Tu frente todavía no está configurado. Avisá al administrador.");
      return;
    }
    setEditing(null);
    setFrenteId(frentesVisibles[0].id);
    setFecha(todayISO());
    setTareas("");
    setNovedades("");
    setNumeroParte("");
    setHoras(horasIniciales(frentesVisibles[0].id));
    setArchivosSeleccionados([]);
    setArchivosActuales([]);
    detenerGrabacion(true);
    limpiarAudio();
    setShowForm(true);
  }

  function abrirEditar(parte) {
    setEditing(parte);
    setFrenteId(parte.frente_id);
    setFecha(parte.fecha);
    setTareas(parte.tareas || "");
    setNovedades(parte.novedades || "");
    setNumeroParte(parte.numero_parte_bunge || "");
    setHoras(
      Array.isArray(parte.horas_por_persona) && parte.horas_por_persona.length > 0
        ? parte.horas_por_persona.map((h) => ({ nombre: h.nombre || "", horas: String(h.horas ?? "") }))
        : horasIniciales(parte.frente_id)
    );
    setArchivosSeleccionados([]);
    setArchivosActuales(parte.archivos || []);
    detenerGrabacion(true);
    limpiarAudio();
    setShowForm(true);
  }

  async function comprimirSiEsImagen(file) {
    if (!file.type.startsWith("image/") || file.size < 600 * 1024) return file;
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1920;
      let { width, height } = bitmap;
      if (width <= maxDim && height <= maxDim) return file;
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, 0, 0, width, height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, file.type, 0.72));
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], file.name, { type: file.type, lastModified: Date.now() });
    } catch {
      return file;
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (enviando) return;
    setError(null);

    if (!frenteId) {
      setError("Elegí el frente de trabajo.");
      return;
    }

    if (editing && !navigator.onLine) {
      setError("Sin conexión: no se puede editar un parte. Esperá a que vuelva la red.");
      return;
    }

    setEnviando(true);
    setProgreso(archivosSeleccionados.length > 0 ? `Preparando ${archivosSeleccionados.length} archivo(s)...` : "");

    if (archivosSeleccionados.length + archivosActuales.length > 30) {
      setError("Máximo 30 archivos por parte. Quitá algunos e intentá de nuevo.");
      setEnviando(false);
      setProgreso("");
      return;
    }

    // Primero comprimimos todo: sirve igual para subir y para la cola.
    const archivosSubidos = [...archivosActuales];
    const comprimidos = [];
    try {
      for (let idx = 0; idx < archivosSeleccionados.length; idx++) {
        let file = archivosSeleccionados[idx];
        if (file.type.startsWith("image/") && file.size > 600 * 1024) {
          setProgreso(`Comprimiendo ${idx + 1}/${archivosSeleccionados.length}: ${file.name}`);
          file = await comprimirSiEsImagen(file);
        }
        if (file.size > 15 * 1024 * 1024) {
          throw new Error(`${file.name} supera 15 MB incluso comprimida. Achicala o subí menos archivos.`);
        }
        comprimidos.push(file);
      }
    } catch (err) {
      setError(err.message || String(err));
      setEnviando(false);
      setProgreso("");
      return;
    }

    const payload = {
      frente_id: frenteId,
      fecha,
      tareas: tareas.trim() || null,
      novedades: novedades.trim() || null,
      archivos: archivosSubidos.length ? archivosSubidos : null,
    };

    if (esBunge) {
      payload.numero_parte_bunge = numeroParte.trim() || null;
      const horasOk = horas
        .filter((h) => h.nombre.trim() || String(h.horas).trim())
        .map((h) => ({ nombre: h.nombre.trim() || "Sin nombre", horas: Number(h.horas) || 0 }));
      payload.horas_por_persona = horasOk.length ? horasOk : null;
    } else {
      payload.numero_parte_bunge = null;
      payload.horas_por_persona = null;
    }

    // Sin conexión: guardamos el parte con sus fotos en el dispositivo.
    // Se sube solo cuando vuelva la red (ver lib/offline/cola.js).
    if (!navigator.onLine) {
      setProgreso("Sin conexión: guardando en el dispositivo...");
      try {
        await encolar({
          tipo: "parte",
          usuario: session?.user?.email || null,
          datos: { ...payload, usuario_email: session?.user?.email || null },
          archivos: comprimidos.map((file, idx) => ({
            name: file.name,
            type: file.type || "",
            blob: file,
            path: `${frenteId}/${Date.now()}-${idx}-${file.name
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-zA-Z0-9._-]/g, "_")}`,
          })),
        });
      } catch (err) {
        setError("No se pudo guardar sin conexión: " + (err?.message || err));
        setEnviando(false);
        setProgreso("");
        return;
      }
      detenerGrabacion(true);
      limpiarAudio();
      limpiarBorrador();
      setShowForm(false);
      setConfirmacion("Sin conexión: parte guardado en este dispositivo. Se subirá solo cuando vuelva la red.");
      setTimeout(() => setConfirmacion(null), 6000);
      setEnviando(false);
      setProgreso("");
      return;
    }

    // Con conexión: subimos las fotos y guardamos el parte.
    try {
      for (let idx = 0; idx < comprimidos.length; idx++) {
        const file = comprimidos[idx];
        setProgreso(`Subiendo ${idx + 1}/${comprimidos.length}: ${file.name}`);
        const nombreSeguro = file.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${frenteId}/${Date.now()}-${idx}-${nombreSeguro}`;
        const { error: uploadError } = await supabase.storage.from("partes-diarios").upload(path, file, { cacheControl: "3600", upsert: false });
        if (uploadError) {
          throw new Error(`Error al subir ${file.name}: ${uploadError.message}`);
        }
        const { data: pub } = supabase.storage.from("partes-diarios").getPublicUrl(path);
        archivosSubidos.push({ name: file.name, url: pub.publicUrl, type: file.type || "" });
      }
    } catch (err) {
      setError(err.message || String(err));
      setEnviando(false);
      setProgreso("");
      return;
    }
    payload.archivos = archivosSubidos.length ? archivosSubidos : null;
    setProgreso("Guardando parte...");

    let error;
    if (editing) {
      ({ error } = await supabase.from("partes_diarios").update(payload).eq("id", editing.id));
    } else {
      payload.usuario_email = session?.user?.email || null;
      ({ error } = await supabase.from("partes_diarios").insert(payload));
    }

    setEnviando(false);
    setProgreso("");
    if (error) {
      setError(error.message);
      return;
    }
    detenerGrabacion(true);
    limpiarAudio();
    limpiarBorrador();
    setShowForm(false);
    setConfirmacion(editing ? "Parte actualizado" : "Parte guardado");
    setTimeout(() => setConfirmacion(null), 3000);
    recargar();
  }

  async function borrar(parte) {
    if (!navigator.onLine) {
      setError("Sin conexión: no se puede eliminar un parte. Esperá a que vuelva la red.");
      return;
    }
    const { error } = await supabase.from("partes_diarios").delete().eq("id", parte.id);
    if (error) {
      setError(error.message);
      return;
    }
    setConfirmarBorrar(null);
    setConfirmacion("Parte eliminado");
    setTimeout(() => setConfirmacion(null), 3000);
    recargar();
  }

  function puedeEditar(parte) {
    if (soloLectura) return false;
    return esGestion || parte.usuario_email === session?.user?.email;
  }

  async function cargarAccesos() {
    const { data, error } = await supabase.rpc("lista_supervision_accesos");
    if (!error) setAccesos(data || []);
  }

  useEffect(() => {
    if (rol === "admin") cargarAccesos();
  }, [rol]);

  async function asignarAcceso(e) {
    e.preventDefault();
    setError(null);
    if (!accesoEmail.trim() || !accesoFrente) {
      setError("Escribí el correo del supervisor y elegí el frente.");
      return;
    }
    setGuardandoAcceso(true);
    const { data, error } = await supabase.rpc("asignar_frente_supervision", {
      p_email: accesoEmail.trim(),
      p_frente_id: accesoFrente,
    });
    setGuardandoAcceso(false);
    const r = data?.[0];
    if (error || !r?.ok) {
      setError(error?.message || r?.mensaje || "No se pudo otorgar el acceso.");
      return;
    }
    setAccesoEmail("");
    setAccesoFrente("");
    setConfirmacion("Acceso otorgado");
    setTimeout(() => setConfirmacion(null), 3000);
    cargarAccesos();
  }

  async function quitarAcceso(userId, frenteId) {
    setError(null);
    const { data, error } = await supabase.rpc("quitar_frente_supervision", {
      p_user_id: userId,
      p_frente_id: frenteId,
    });
    const r = data?.[0];
    if (error || !r?.ok) {
      setError(error?.message || r?.mensaje || "No se pudo quitar el acceso.");
      return;
    }
    setConfirmacion("Acceso quitado");
    setTimeout(() => setConfirmacion(null), 3000);
    cargarAccesos();
  }

  const accesosPorEmail = useMemo(() => {
    const map = {};
    accesos.forEach((a) => {
      (map[a.email] = map[a.email] || []).push(a);
    });
    return map;
  }, [accesos]);

  // Importar mensajes de WhatsApp a un parte de cualquier frente,
  // con las fotos que mandaron los encargados.
  const [waAbierto, setWaAbierto] = useState(false);
  const [waFecha, setWaFecha] = useState(todayISO());
  const [waFrente, setWaFrente] = useState("");
  const [waMensajes, setWaMensajes] = useState([]);
  const [waCargando, setWaCargando] = useState(false);
  const [waSeleccion, setWaSeleccion] = useState({});
  const [waArmando, setWaArmando] = useState(false);
  const [waError, setWaError] = useState(null);
  const [waFotos, setWaFotos] = useState({});

  async function cargarMensajesWA(dia) {
    setWaCargando(true);
    setWaError(null);
    const { data, error: err } = await supabase
      .from("whatsapp_mensajes")
      .select("id, telefono, nombre, tipo, texto, transcripcion, fecha, media")
      .eq("dia", dia)
      .order("fecha", { ascending: true })
      .limit(100);

    if (err) {
      setWaCargando(false);
      setWaMensajes([]);
      setWaError("No se pudieron leer los mensajes: " + err.message);
      return;
    }

    const lista = data || [];
    setWaMensajes(lista);
    const sel = {};
    agruparMensajes(lista).forEach((g) => {
      sel[g.id] = true;
    });
    setWaSeleccion(sel);

    // Las fotos están en un bucket privado: se abren con URL firmada.
    const fotos = {};
    for (const m of lista) {
      if (m.media?.path && String(m.media.mime || "").startsWith("image/")) {
        const { data: firmada } = await supabase.storage
          .from("whatsapp-media")
          .createSignedUrl(m.media.path, 3600);
        if (firmada?.signedUrl) fotos[m.id] = firmada.signedUrl;
      }
    }
    setWaFotos(fotos);
    setWaCargando(false);
  }

  async function abrirWhatsApp() {
    if (frentesVisibles.length === 0) {
      setError("No hay frentes cargados para asignar el parte.");
      return;
    }
    setWaFrente((prev) => prev || frentesVisibles[0].id);
    setWaAbierto(true);
    setWaError(null);
    await cargarMensajesWA(waFecha);
  }

  function cambiarDiaWA(dia) {
    setWaFecha(dia);
    cargarMensajesWA(dia);
  }

  const waGrupos = useMemo(() => agruparMensajes(waMensajes), [waMensajes]);

  async function armarParteWA() {
    const ids = waGrupos.filter((g) => waSeleccion[g.id]).flatMap((g) => g.ids);
    if (!ids.length) {
      setWaError("Marcá al menos un mensaje de WhatsApp.");
      return;
    }
    setWaArmando(true);
    setWaError(null);
    try {
      const {
        data: { session: sesion },
      } = await supabase.auth.getSession();
      if (!sesion?.access_token) throw new Error("Tu sesión venció. Volvé a iniciar sesión.");

      const res = await fetch("/api/ai/parte-frente", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sesion.access_token}` },
        body: JSON.stringify({ fecha: waFecha, frente_id: waFrente, mensajes: ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "No se pudo armar el parte.");

      // Se precarga el formulario de siempre: la IA propone y el usuario confirma.
      setEditing(null);
      setFrenteId(waFrente);
      setFecha(waFecha);
      setTareas(json?.datos?.tareas || "");
      setNovedades(json?.datos?.novedades || "");

      const base = horasIniciales(waFrente);
      const detectadas = json?.datos?.horas || [];
      if (detectadas.length) {
        const mapa = {};
        base.forEach((h) => {
          mapa[h.nombre] = h;
        });
        detectadas.forEach((h) => {
          mapa[h.nombre] = { nombre: h.nombre, horas: String(h.horas) };
        });
        setHoras(Object.values(mapa));
      } else {
        setHoras(base);
      }

      setArchivosSeleccionados([]);
      setArchivosActuales(Array.isArray(json?.archivos) ? json.archivos : []);
      detenerGrabacion(true);
      limpiarAudio();
      setWaAbierto(false);
      setShowForm(true);
      setConfirmacion(
        `Borrador armado con ${json.usados} mensaje(s) y ${(json.archivos || []).length} adjunto(s). Revisalo antes de guardar.`
      );
      setTimeout(() => setConfirmacion(null), 5000);
    } catch (err) {
      setWaError(err.message);
    } finally {
      setWaArmando(false);
    }
  }

  async function borrarGrupoWA(grupo) {
    const confirma = window.confirm(
      `¿Eliminar ${grupo.mensajes.length > 1 ? `estos ${grupo.mensajes.length} mensajes` : "este mensaje"} de ${grupo.nombre || grupo.telefono}? Si tienen adjuntos, también se borran.`
    );
    if (!confirma) return;

    const paths = grupo.medias.map((m) => m.path).filter(Boolean);
    if (paths.length) await supabase.storage.from("whatsapp-media").remove(paths);

    const { error: err } = await supabase.from("whatsapp_mensajes").delete().in("id", grupo.ids);
    if (err) {
      setWaError("No se pudo eliminar: " + err.message);
      return;
    }
    setWaMensajes((prev) => prev.filter((x) => !grupo.ids.includes(x.id)));
    setWaSeleccion((prev) => {
      const nuevo = { ...prev };
      delete nuevo[grupo.id];
      return nuevo;
    });
  }

  function imprimir(parte) {
    setImprimirParte(parte);
    setImprimirConImagenes(true);
    const tituloOriginal = document.title;
    document.title = `Parte-${parte.fecha}-${(nombreFrente[parte.frente_id] || "frente").replace(/\s+/g, "-")}`;
    function restaurar() {
      document.title = tituloOriginal;
      window.removeEventListener("afterprint", restaurar);
    }
    window.addEventListener("afterprint", restaurar);
    setTimeout(() => window.print(), 100);
  }

  return (
    <>
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <ClipboardList size={20} color="#F4791E" />
          <div>
            <h1 className="font-display text-3xl font-semibold">Partes diarios</h1>
            <p className="text-sm text-[#6B6558] mt-0.5">{esGestion ? "Todos los frentes" : esSupervision ? "Frentes asignados" : "Tu frente"}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {esGestion && (
            <button
              onClick={abrirWhatsApp}
              className="flex items-center gap-1.5 bg-white border border-line text-ink px-4 py-2 rounded-sm text-sm font-medium hover:bg-[#F2EEE3] transition-colors"
            >
              <MessageSquare size={16} /> Importar WhatsApp
            </button>
          )}
          {!soloLectura && (
            <button onClick={abrirNuevo} className="flex items-center gap-1.5 bg-ink text-paper px-4 py-2 rounded-sm text-sm font-medium hover:bg-[#333731] transition-colors">
              <Plus size={16} /> Nuevo parte
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-sm text-red mb-4">Error: {error}</p>}
      {confirmacion && <p className="text-sm text-green mb-4">{confirmacion}</p>}

      {(esGestion || esSupervision) && frentes.length > 0 && (
        <div className="mb-4">
          <select
            value={filtroFrente}
            onChange={(e) => setFiltroFrente(e.target.value)}
            className="bg-white border border-line rounded-sm px-3 py-2 text-sm text-ink"
          >
            <option value="todos">Todos los frentes</option>
            {frentes.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nombre}
              </option>
            ))}
          </select>
        </div>
      )}

      {esAdmin && (
        <div className="bg-white border border-line rounded-sm mb-4">
          <button
            onClick={() => setMostrarAccesos((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <span className="flex items-center gap-2 text-sm font-medium text-ink">
              <ShieldCheck size={15} color="#F4791E" /> Accesos de supervisión ({accesos.length})
            </span>
            <ChevronDown size={15} className={`text-[#8A8578] transition-transform ${mostrarAccesos ? "rotate-180" : ""}`} />
          </button>
          {mostrarAccesos && (
            <div className="px-4 pb-4 pt-1 border-t border-[#EFEBE0]">
              <p className="text-xs text-[#6B6558] my-2">Elegí qué frentes puede ver cada supervisor (solo lectura e impresión).</p>
              <form onSubmit={asignarAcceso} className="flex flex-col sm:flex-row gap-2 mb-3">
                <input
                  className={inputCls + " flex-1"}
                  value={accesoEmail}
                  onChange={(e) => setAccesoEmail(e.target.value)}
                  placeholder="Correo del supervisor"
                />
                <select className={inputCls + " sm:w-52"} value={accesoFrente} onChange={(e) => setAccesoFrente(e.target.value)}>
                  <option value="">— Frente —</option>
                  {frentes.map((f) => (
                    <option key={f.id} value={f.id}>{f.nombre}</option>
                  ))}
                </select>
                <button type="submit" disabled={guardandoAcceso} className="bg-ink text-paper px-4 py-2 rounded-sm text-sm font-medium hover:bg-[#333731] disabled:opacity-60 shrink-0">
                  {guardandoAcceso ? "Guardando..." : "Otorgar"}
                </button>
              </form>
              {Object.keys(accesosPorEmail).length === 0 && (
                <p className="text-xs text-[#8A8578]">Todavía no hay accesos otorgados.</p>
              )}
              {Object.entries(accesosPorEmail).map(([email, lista]) => (
                <div key={email} className="flex items-start justify-between gap-2 py-2 border-t border-[#EFEBE0] first:border-t-0">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink truncate">{email}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {lista.map((a) => (
                        <span key={a.frente_id} className="inline-flex items-center gap-1 text-xs bg-[#F7F4EC] border border-[#EFEBE0] rounded-sm px-2 py-0.5">
                          {a.frente_nombre}
                          <button onClick={() => quitarAcceso(a.user_id, a.frente_id)} className="text-[#C7522A] hover:text-red" title="Quitar acceso">
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {errorLista && (
        <p className="text-sm text-red mb-3">No se pudieron cargar los partes: {errorLista}</p>
      )}

      <div className="space-y-3">
        {cargandoPartes && <p className="text-center text-sm text-[#8A8578] py-8">Cargando...</p>}
        {!cargandoPartes &&
          partesFiltradas.map((p) => (
            <div key={p.id} className="bg-white border border-line rounded-sm p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-block text-xs font-medium px-2 py-0.5 rounded-sm bg-[#EAF0F5] text-[#2E6F9E]">
                    {nombreFrente[p.frente_id] || "Frente"}
                  </span>
                  <span className="font-mono text-xs text-[#6B6558]">{formatFecha(p.fecha)}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => imprimir(p)} className="p-2 border border-line rounded-sm text-[#4A4B4D]" title="Imprimir parte">
                    <Printer size={14} />
                  </button>
                  {puedeEditar(p) && (
                    <>
                      <button onClick={() => abrirEditar(p)} className="p-2 border border-line rounded-sm text-[#4A4B4D]" title="Editar parte">
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => setConfirmarBorrar(p)} className="p-2 border border-line rounded-sm text-red" title="Eliminar parte">
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(p.numero_parte_bunge || (p.horas_por_persona && p.horas_por_persona.length > 0)) && (
                <div className="bg-[#EAF0F5] border border-[#C9DCE8] rounded-sm px-3 py-2 mb-2">
                  {p.numero_parte_bunge && (
                    <div className="text-[10px] uppercase tracking-wide text-[#2E6F9E] mb-1">
                      N° de parte Bunge: <span className="font-mono normal-case">{p.numero_parte_bunge}</span>
                    </div>
                  )}
                  {p.horas_por_persona && p.horas_por_persona.length > 0 && (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                      {p.horas_por_persona.map((h, i) => (
                        <div key={i} className="flex justify-between text-sm text-[#3B5166]">
                          <span className="truncate pr-2">{h.nombre}</span>
                          <span className="font-mono shrink-0">{h.horas} h</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {p.tareas && (
                <div className="text-sm mb-2">
                  <span className="block text-[10px] uppercase tracking-wide text-[#8A8578] mb-0.5">Tareas realizadas</span>
                  <p className="text-[#4A463D] whitespace-pre-wrap">{p.tareas}</p>
                </div>
              )}

              {p.novedades && (
                <div className="bg-[#FBEFE6] border border-[#EFD9C4] rounded-sm px-3 py-2 mb-2">
                  <span className="block text-[10px] uppercase tracking-wide text-[#B25A1E] mb-0.5">Novedades</span>
                  <p className="text-sm text-[#8A4A16] whitespace-pre-wrap">{p.novedades}</p>
                </div>
              )}

              {p.archivos && p.archivos.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  {p.archivos.map((a, i) => {
                    if (!a.type?.startsWith("image/")) {
                      return (
                        <a key={i} href={a.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-[#3B5166] hover:underline">
                          <FileText size={14} /> {a.name}
                        </a>
                      );
                    }
                    // Las fotos del parte se abren en el carrusel.
                    const fotos = p.archivos.filter((f) => f.type?.startsWith("image/"));
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setCarrusel({ fotos, indice: fotos.indexOf(a) })}
                        title={a.name}
                        className="block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={a.url} alt={a.name} loading="lazy" className="h-20 w-20 object-cover rounded-sm border border-line bg-[#F7F4EC] hover:opacity-85" onError={(e) => { const t = e.currentTarget; t.style.display = 'none'; const f = t.nextElementSibling; if (f) f.style.display = 'flex'; }} />
                        <span style={{display: 'none'}} className="h-20 w-20 items-center justify-center rounded-sm border border-line bg-[#F7F4EC] text-[10px] text-[#8A8578] text-center p-1 leading-tight">{a.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-2 border-t border-[#EFEBE0] text-xs text-[#8A8578]">
                {p.usuario_email?.replace("@simonetti.local", "") || "—"}
              </div>
            </div>
          ))}
        {!cargandoPartes && partesFiltradas.length === 0 && (
          <p className="text-center text-sm text-[#8A8578] py-8">Aún no hay partes diarios cargados.</p>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 mt-4 flex-wrap">
        <span className="text-xs text-[#8A8578]">
          Mostrando {partesFiltradas.length} de {totalPartes} parte{totalPartes !== 1 ? "s" : ""}
        </span>
        {hayMas && (
          <button
            onClick={cargarMas}
            disabled={cargandoMas}
            className="px-4 py-2 border border-line bg-white rounded-sm text-sm font-medium hover:bg-[#F2EEE3] disabled:opacity-50"
          >
            {cargandoMas ? "Cargando..." : "Cargar más"}
          </button>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-start sm:items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-card w-full max-w-lg rounded-sm border border-line shadow-2xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-line">
              <h3 className="font-display text-xl font-semibold">{editing ? "Editar parte diario" : "Nuevo parte diario"}</h3>
              <button onClick={cerrarFormulario}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submit} className="p-5">
              {!editing && (
                <p className="text-[11px] text-[#8A8578] mb-3">
                  {borradorRecuperado
                    ? "Recuperamos lo que tenías escrito sin guardar."
                    : "Borrador automático: si se corta la señal, lo escrito queda en este dispositivo."}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Frente de trabajo">
                  <select
                    className={inputCls}
                    value={frenteId}
                    onChange={(e) => {
                      setFrenteId(e.target.value);
                      setNumeroParte("");
                      setHoras(horasIniciales(e.target.value));
                    }}
                    disabled={!esAdmin && frentesVisibles.length <= 1}
                  >
                    {frentesVisibles.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nombre}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Fecha">
                  <input type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} required />
                </Field>
              </div>

              {esBunge && (
                <>
                  <Field label="N° de parte diario de Bunge">
                    <input className={inputCls} value={numeroParte} onChange={(e) => setNumeroParte(e.target.value)} placeholder="Ej. 4521" />
                  </Field>

                  <Field label="Horas por persona del sector">
                    <div className="space-y-2">
                      {horas.length === 0 && (
                        <p className="text-xs text-[#8A8578]">No hay personas cargadas en el organigrama para este frente. Agregalas abajo.</p>
                      )}
                      {horas.map((h, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            className={inputCls}
                            list="personal-sector"
                            value={h.nombre}
                            onChange={(e) => setHoras((prev) => prev.map((x, i) => (i === idx ? { ...x, nombre: e.target.value } : x)))}
                            placeholder="Elegí o escribí el nombre"
                          />
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            className={inputCls + " shrink-0"}
                            style={{ width: "4.5rem", appearance: "textfield", WebkitAppearance: "none" }}
                            value={h.horas}
                            onChange={(e) => setHoras((prev) => prev.map((x, i) => (i === idx ? { ...x, horas: e.target.value } : x)))}
                            placeholder="hs"
                          />
                          <button
                            type="button"
                            onClick={() => setHoras((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-[#8A8578] hover:text-red p-1 shrink-0"
                            title="Quitar persona"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                      <datalist id="personal-sector">
                        {(personasPorFrente[frenteId] || []).map((n, i) => (
                          <option key={i} value={n} />
                        ))}
                      </datalist>
                      <button
                        type="button"
                        onClick={() => setHoras((prev) => [...prev, { nombre: "", horas: "" }])}
                        className="flex items-center gap-1 text-sm text-[#3B5166] hover:underline"
                      >
                        <Plus size={14} /> Agregar persona
                      </button>
                    </div>
                  </Field>
                </>
              )}

              {!soloLectura && (
                <div className="border border-line rounded-sm bg-[#F9F7F1] px-3 py-3 mb-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-[#6B6558]">
                      <Sparkles size={13} color="#F4791E" /> Dictar el parte
                    </span>
                    <div className="flex items-center gap-2">
                      {pidiendoPermiso ? (
                        <span className="flex items-center gap-1.5 border border-line bg-white px-3 py-1.5 rounded-sm text-sm font-medium text-[#6B6558]">
                          <Loader2 size={14} className="animate-spin" /> Pidiendo permiso...
                        </span>
                      ) : !grabando ? (
                        <button
                          type="button"
                          onClick={empezarGrabacion}
                          disabled={iaLeyendo}
                          className="flex items-center gap-1.5 border border-line bg-white px-3 py-1.5 rounded-sm text-sm font-medium text-ink hover:bg-[#F2EEE3] disabled:opacity-60"
                        >
                          <Mic size={15} /> Grabar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => detenerGrabacion()}
                          className="flex items-center gap-1.5 bg-[#C7522A] text-white px-3 py-1.5 rounded-sm text-sm font-medium hover:bg-red"
                        >
                          <Square size={12} /> Detener {String(Math.floor(segundos / 60)).padStart(2, "0")}:
                          {String(segundos % 60).padStart(2, "0")}
                        </button>
                      )}
                      <label className="flex items-center gap-1.5 border border-line bg-white px-3 py-1.5 rounded-sm text-sm font-medium text-ink hover:bg-[#F2EEE3] cursor-pointer">
                        <Paperclip size={14} /> Subir audio
                        <input
                          type="file"
                          accept="audio/*,.m4a,.mp3,.ogg,.oga,.wav,.aac,.amr,.3gp,.opus,.flac,.webm"
                          className="hidden"
                          onChange={onAudioFile}
                        />
                      </label>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#8A8578] mt-1.5">
                    Grabá un audio contando lo que se hizo en la jornada y la IA redacta tareas y novedades.
                    Si el micrófono no funciona, grabá con la app del teléfono y usá «Subir audio».
                  </p>

                  {iaDisponible === false && (
                    <p className="text-xs text-[#8A8578] mt-1">
                      La lectura automática no está configurada. Podés escribir el parte a mano.
                    </p>
                  )}

                  {audioInfo && (
                    <p className="text-[11px] text-[#6B6558] mt-2">
                      Audio: <span className="font-medium">{audioInfo.nombre}</span> ({audioInfo.peso})
                    </p>
                  )}

                  {audioUrl && (
                    <div className="flex items-center gap-2 mt-1.5">
                      <audio src={audioUrl} controls className="h-8 w-full max-w-[280px]" />
                      <button
                        type="button"
                        onClick={limpiarAudio}
                        className="text-[#8A8578] hover:text-red p-1"
                        title="Descartar audio"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}

                  {iaLeyendo && (
                    <p className="flex items-center gap-1.5 text-xs text-[#2E6F9E] mt-2">
                      <Loader2 size={13} className="animate-spin" /> Enviando el audio y redactando el parte...
                    </p>
                  )}

                  {iaError && (
                    <div className="mt-2">
                      <p className="text-xs text-red">{iaError}</p>
                      {ultimoAudioRef.current && !iaLeyendo && (
                        <button
                          type="button"
                          onClick={() => leerAudio(ultimoAudioRef.current)}
                          className="mt-1 text-xs font-medium text-[#2E6F9E] hover:underline"
                        >
                          Reintentar lectura
                        </button>
                      )}
                    </div>
                  )}

                  {iaResultado && (
                    <div className="mt-2 border border-[#B9CBA9] bg-[#EAF0E4] rounded-sm px-3 py-2.5">
                      {iaResultado.tareas ? (
                        <div className="mb-2">
                          <span className="block text-[10px] uppercase tracking-wide text-[#3D5A2E]">
                            Tareas detectadas
                          </span>
                          <p className="text-xs whitespace-pre-wrap text-[#2F4A22]">{iaResultado.tareas}</p>
                        </div>
                      ) : null}
                      {iaResultado.novedades ? (
                        <div className="mb-2">
                          <span className="block text-[10px] uppercase tracking-wide text-[#8A4A16]">
                            Novedades detectadas
                          </span>
                          <p className="text-xs whitespace-pre-wrap text-[#8A4A16]">{iaResultado.novedades}</p>
                        </div>
                      ) : null}
                      {!iaResultado.tareas && !iaResultado.novedades && (
                        <p className="text-xs text-[#6B6558] mb-2">
                          No se entendió el audio. Probá grabarlo de nuevo.
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {(iaResultado.tareas || iaResultado.novedades) && (
                          <>
                            <button
                              type="button"
                              onClick={() => aplicarResultado("reemplazar")}
                              className="flex items-center gap-1 bg-[#3D5A2E] text-white px-2.5 py-1.5 rounded-sm text-xs font-medium hover:bg-[#2F4A22]"
                            >
                              <Check size={13} /> Usar
                            </button>
                            {(tareas.trim() || novedades.trim()) && (
                              <button
                                type="button"
                                onClick={() => aplicarResultado("agregar")}
                                className="border border-[#B9CBA9] bg-white px-2.5 py-1.5 rounded-sm text-xs font-medium text-[#3D5A2E] hover:bg-[#F2EEE3]"
                              >
                                Agregar al final
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={limpiarAudio}
                          className="text-xs text-[#6B6558] hover:underline"
                        >
                          Descartar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <Field label="Tareas realizadas">
                <textarea className={textareaCls} value={tareas} onChange={(e) => setTareas(e.target.value)} placeholder="Detallá qué se hizo en la jornada..." />
              </Field>

              <Field label="Novedades">
                <textarea className={textareaCls} value={novedades} onChange={(e) => setNovedades(e.target.value)} placeholder="Incidentes, faltas de material, clima, pendientes..." />
              </Field>

              <Field label="Fotos / archivos (opcional)">
                <label className="flex items-center gap-2 border border-dashed border-line rounded-sm px-3 py-2.5 text-sm text-[#6B6558] cursor-pointer hover:bg-[#F2EEE3] transition-colors">
                  <Paperclip size={15} />
                  {archivosSeleccionados.length > 0 ? `${archivosSeleccionados.length} archivo(s) nuevo(s)` : "Elegir fotos o archivos"}
                  <input type="file" multiple accept="image/*,.pdf,.dxf,.dwg" className="hidden" onChange={(e) => setArchivosSeleccionados(Array.from(e.target.files || []))} />
                </label>
                {archivosActuales.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {archivosActuales.map((a, idx) => (
                      <li key={idx} className="flex items-center justify-between bg-[#F2EEE3] rounded-sm px-2.5 py-1.5 text-xs text-[#4A463D]">
                        <span className="truncate pr-2">{a.name}</span>
                        <button
                          type="button"
                          onClick={() => setArchivosActuales((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#8A8578] hover:text-red flex-shrink-0"
                        >
                          <X size={13} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Field>

              {enviando && progreso && <p className="text-xs text-[#6B6558] text-center mt-2">{progreso}</p>}
              <button type="submit" disabled={enviando} className="w-full mt-2 bg-ink text-paper py-2.5 rounded-sm text-sm font-medium hover:bg-[#333731] disabled:opacity-60">
                {enviando ? (progreso || "Guardando...") : editing ? "Guardar cambios" : "Guardar parte"}
              </button>
            </form>
          </div>
        </div>
      )}

      {confirmarBorrar && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-card w-full max-w-sm rounded-sm border border-line shadow-2xl p-5">
            <h3 className="font-display text-xl font-semibold mb-2">¿Eliminar parte?</h3>
            <p className="text-sm text-[#6B6558] mb-5">
              El parte del {confirmarBorrar.fecha} de <span className="font-medium text-ink">{nombreFrente[confirmarBorrar.frente_id]}</span> se va a eliminar
              definitivamente.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmarBorrar(null)} className="flex-1 py-2 rounded-sm text-sm font-medium border border-line hover:bg-[#F2EEE3]">
                Cancelar
              </button>
              <button onClick={() => borrar(confirmarBorrar)} className="flex-1 py-2 rounded-sm text-sm font-medium bg-red text-white hover:opacity-90">
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {waAbierto && (
        <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-card w-full max-w-2xl rounded-sm border border-line shadow-2xl my-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-line">
              <h3 className="font-display text-xl font-semibold">Importar desde WhatsApp</h3>
              <button onClick={() => setWaAbierto(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="p-5">
              <p className="text-xs text-[#6B6558] mb-4">
                Elegí la fecha y el frente, marcá los mensajes del encargado y la IA arma el borrador del parte
                con las fotos incluidas. Después lo revisás y lo guardás como siempre.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <Field label="Fecha de los mensajes">
                  <input
                    type="date"
                    className={inputCls}
                    value={waFecha}
                    onChange={(e) => cambiarDiaWA(e.target.value)}
                  />
                </Field>
                <Field label="Frente al que pertenece el parte">
                  <select className={inputCls} value={waFrente} onChange={(e) => setWaFrente(e.target.value)}>
                    {frentesVisibles.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nombre}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              {waCargando ? (
                <p className="flex items-center gap-1.5 text-sm text-[#8A8578] py-4">
                  <Loader2 size={15} className="animate-spin" /> Buscando mensajes...
                </p>
              ) : waMensajes.length === 0 ? (
                <p className="text-sm text-[#8A8578] py-3">
                  No llegaron mensajes de WhatsApp en esa fecha. Los encargados tienen que escribir al número de
                  la empresa.
                </p>
              ) : (
                <ul className="space-y-1.5 max-h-72 overflow-y-auto pr-1 mb-3">
                  {waGrupos.map((g) => (
                    <li key={g.id} className="bg-[#F7F4EC] rounded-sm px-3 py-2">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-1 shrink-0"
                          checked={Boolean(waSeleccion[g.id])}
                          onChange={(e) =>
                            setWaSeleccion((prev) => ({ ...prev, [g.id]: e.target.checked }))
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2 text-[11px] text-[#8A8578]">
                            <span className="font-medium text-[#4A463D]">{g.nombre || g.telefono}</span>
                            <span className="flex items-center gap-2 shrink-0">
                              <span>
                                {new Date(g.fecha).toLocaleTimeString("es-AR", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  timeZone: "America/Argentina/Cordoba",
                                })}
                                {g.mensajes.length > 1 ? ` · ${g.mensajes.length} juntos` : ""}
                                {g.cantidadFotos > 0 ? ` · ${g.cantidadFotos} foto(s)` : ""}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  borrarGrupoWA(g);
                                }}
                                className="text-[#8A8578] hover:text-red"
                                title="Eliminar reporte"
                              >
                                <Trash2 size={13} />
                              </button>
                            </span>
                          </span>

                          {g.textos.map((t, i) => (
                            <span key={i} className="block text-sm text-[#4A463D] mt-0.5 whitespace-pre-wrap">
                              {t}
                            </span>
                          ))}

                          {g.medias.length > 0 && (
                            <span className="flex flex-wrap gap-2 mt-2">
                              {g.medias.map((media, i) =>
                                waFotos[media.mensajeId] ? (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      const fotosGrupo = g.medias
                                        .filter((m) => waFotos[m.mensajeId])
                                        .map((m) => ({ url: waFotos[m.mensajeId], name: m.name }));
                                      setCarrusel({
                                        fotos: fotosGrupo,
                                        indice: fotosGrupo.findIndex((f) => f.url === waFotos[media.mensajeId]),
                                      });
                                    }}
                                    className="block"
                                    title="Ver foto"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={waFotos[media.mensajeId]}
                                      alt="Foto del parte"
                                      className="max-h-28 rounded-sm border border-line hover:opacity-85"
                                    />
                                  </button>
                                ) : (
                                  <span key={i} className="text-xs text-[#3B5166]">
                                    <Paperclip size={11} className="inline mr-1" />
                                    {media.name || "Adjunto"}
                                  </span>
                                )
                              )}
                            </span>
                          )}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}

              {waError && <p className="text-sm text-red mb-3">{waError}</p>}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EFEBE0]">
                <button
                  onClick={() => setWaAbierto(false)}
                  className="px-4 py-2 border border-line rounded-sm text-sm hover:bg-[#F2EEE3]"
                >
                  Cancelar
                </button>
                <button
                  onClick={armarParteWA}
                  disabled={waArmando || waCargando || waMensajes.length === 0}
                  className="flex items-center gap-1.5 px-4 py-2 bg-ink text-paper rounded-sm text-sm font-medium hover:bg-[#333731] disabled:opacity-60"
                >
                  {waArmando ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                  {waArmando ? "Armando parte..." : "Armar parte con IA"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {imprimirParte && (
        <DocPrint titulo={`Parte diario — ${nombreFrente[imprimirParte.frente_id] || "Frente"}`} numero={null}>
          <style>{`@media print { .pc-no-print { display: none !important; } }`}</style>
          <div className="pc-no-print" style={{marginBottom: '12px', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap'}}>
            <label style={{display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer'}}>
              <input type="checkbox" checked={imprimirConImagenes} onChange={(e) => setImprimirConImagenes(e.target.checked)} />
              Incluir imágenes
            </label>
            <div style={{marginLeft: 'auto', display: 'flex', gap: '8px'}}>
              <button onClick={() => window.print()} style={{padding: '6px 12px', background: '#1C1F1C', color: 'white', borderRadius: '4px', fontSize: '12px', border: 'none', cursor: 'pointer'}}>Imprimir</button>
              <button onClick={() => setImprimirParte(null)} style={{padding: '6px 12px', border: '1px solid #D8D2C4', borderRadius: '4px', fontSize: '12px', background: 'white', cursor: 'pointer'}}>Cerrar</button>
            </div>
          </div>
          <DocGrid
            datos={[
              { label: "Frente", valor: nombreFrente[imprimirParte.frente_id] || "—" },
              { label: "Fecha", valor: formatFecha(imprimirParte.fecha) },
              ...(imprimirParte.numero_parte_bunge ? [{ label: "N° Bunge", valor: imprimirParte.numero_parte_bunge }] : []),
              { label: "Registrado por", valor: imprimirParte.usuario_email || "—" },
            ]}
          />
          <DocNota label="Tareas realizadas" texto={imprimirParte.tareas} />
          <DocNota label="Novedades" texto={imprimirParte.novedades} />
          {imprimirParte.horas_por_persona && imprimirParte.horas_por_persona.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: 1, color: "#8A8578", marginBottom: 6 }}>Horas por persona</div>
              <DocTabla head={[{ label: "Persona" }, { label: "Horas", align: "right" }]}>
                {imprimirParte.horas_por_persona.map((h, i) => (
                  <DocFila key={i} zebra={i % 2 === 1} celdas={[{ valor: h.nombre }, { valor: `${h.horas} h`, align: "right" }]} />
                ))}
              </DocTabla>
            </div>
          )}
          {imprimirConImagenes && imprimirParte.archivos && imprimirParte.archivos.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: 1, color: "#8A8578", marginBottom: 6 }}>Imágenes</div>
              <div style={{display: 'flex', flexWrap: 'wrap', gap: '8px'}}>
                {imprimirParte.archivos.filter(a => a.type?.startsWith("image/")).map((a, i) => (
                  <img key={i} src={a.url} alt={a.name} style={{width: '110px', height: '80px', objectFit: 'cover', border: '1px solid #E4DFD3', borderRadius: '4px'}} />
                ))}
              </div>
              {imprimirParte.archivos.filter(a => !a.type?.startsWith("image/")).length > 0 && (
                <div style={{marginTop: '8px', fontSize: '12px'}}>
                  {imprimirParte.archivos.filter(a => !a.type?.startsWith("image/")).map((a, i) => (
                    <div key={i}>{a.name}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DocPrint>
      )}

      {carrusel && (
        <CarruselFotos
          fotos={carrusel.fotos}
          inicio={carrusel.indice}
          onCerrar={() => setCarrusel(null)}
        />
      )}
    </>
  );
}
