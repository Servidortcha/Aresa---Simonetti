"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X, ArrowUp, Loader2, RotateCcw } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../lib/AuthContext";
import ColitoAvatar from "./ColitoAvatar";

const RUTAS_CONOCIDAS =
  /^\/(panel|ingreso-egreso|stock|movimientos|stock-panol|cajas-acopio|trabajos|taller|fabricacion|partes-diarios|horas-quincenales|grua|precios|remitos|ordenes-compra|pagos|nesting|inglete|organigrama|ropa|admin\/usuarios|rrhh\/[a-z]+)$/;

const BIENVENIDA =
  "Hola, soy Colito. Conozco el ERP de punta a punta: contame qué querés hacer y te explico los pasos. Por ejemplo: «¿cómo cargo un parte diario?».";

function Enlace({ ruta, onIr }) {
  return (
    <button
      type="button"
      onClick={() => onIr(ruta)}
      className="inline-flex items-center gap-0.5 font-mono text-[12px] text-[#2E6F9E] underline decoration-dotted underline-offset-2 hover:text-[#1F4E70]"
    >
      {ruta}
    </button>
  );
}

function Texto({ children, onIr }) {
  const partes = String(children).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);

  return (
    <>
      {partes.map((parte, i) => {
        if (parte.startsWith("**") && parte.endsWith("**")) {
          return (
            <strong key={i} className="font-semibold text-ink">
              {parte.slice(2, -2)}
            </strong>
          );
        }
        if (parte.startsWith("`") && parte.endsWith("`")) {
          const valor = parte.slice(1, -1).trim();
          if (RUTAS_CONOCIDAS.test(valor)) return <Enlace key={i} ruta={valor} onIr={onIr} />;
          return (
            <code key={i} className="font-mono text-[12px] bg-black/[0.05] px-1 py-0.5 rounded-sm">
              {valor}
            </code>
          );
        }
        return <span key={i}>{parte}</span>;
      })}
    </>
  );
}

function Cuerpo({ texto, onIr }) {
  const lineas = String(texto || "").split("\n");

  return (
    <div className="space-y-1.5">
      {lineas.map((linea, i) => {
        const l = linea.trim();
        if (!l) return <div key={i} className="h-1" />;

        const bullet = l.match(/^[-*•]\s+(.*)$/);
        if (bullet) {
          return (
            <div key={i} className="flex gap-1.5">
              <span className="text-[#F4791E] leading-5">•</span>
              <span className="flex-1">
                <Texto onIr={onIr}>{bullet[1]}</Texto>
              </span>
            </div>
          );
        }

        const num = l.match(/^(\d+)[.)]\s+(.*)$/);
        if (num) {
          return (
            <div key={i} className="flex gap-1.5">
              <span className="text-[#8A8578] tabular-nums leading-5">{num[1]}.</span>
              <span className="flex-1">
                <Texto onIr={onIr}>{num[2]}</Texto>
              </span>
            </div>
          );
        }

        return (
          <p key={i}>
            <Texto onIr={onIr}>{l}</Texto>
          </p>
        );
      })}
    </div>
  );
}

export default function Asistente() {
  const { rol } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const [disponible, setDisponible] = useState(null);
  const [sugerencias, setSugerencias] = useState([]);
  const [diag, setDiag] = useState(null);
  const [diagCargando, setDiagCargando] = useState(false);

  const finRef = useRef(null);
  const inputRef = useRef(null);
  const iniciadoRef = useRef(false);

  const iniciar = useCallback(async () => {
    if (iniciadoRef.current) return;
    iniciadoRef.current = true;

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setDisponible(false);
        return;
      }

      const res = await fetch("/api/ai/asistente", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setDisponible(false);
        return;
      }
      setDisponible(Boolean(json?.disponible));
      setSugerencias(Array.isArray(json?.sugerencias) ? json.sugerencias : []);
    } catch {
      setDisponible(false);
    }
  }, []);

  useEffect(() => {
    if (abierto) iniciar();
  }, [abierto, iniciar]);

  useEffect(() => {
    if (!abierto) return;
    inputRef.current?.focus();
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    function onKey(e) {
      if (e.key === "Escape") setAbierto(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [abierto]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensajes, cargando, abierto]);

  function irA(ruta) {
    setAbierto(false);
    router.push(ruta);
  }

  async function probarConexion() {
    setDiagCargando(true);
    setDiag(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const res = await fetch("/api/ai/asistente?diag=1", {
        headers: { Authorization: `Bearer ${session?.access_token || ""}` },
      });
      const json = await res.json().catch(() => ({}));
      if (json?.ok) {
        setDiag(`Conectó con ${json.modelo} en ${(json.ms / 1000).toFixed(1)} s. Respuesta: «${json.respuesta}».`);
      } else {
        setDiag(`Falló${json?.ms ? ` en ${(json.ms / 1000).toFixed(1)} s` : ""}: ${json?.error || "sin detalle"}`);
      }
    } catch (err) {
      setDiag("No se pudo hacer la prueba: " + err.message);
    } finally {
      setDiagCargando(false);
    }
  }

  async function enviar(pregunta) {
    const limpio = String(pregunta ?? texto).replace(/\s+/g, " ").trim();
    if (!limpio || cargando || disponible === false) return;

    const historial = mensajes.slice(-10);
    setMensajes((prev) => [...prev, { rol: "usuario", texto: limpio }]);
    setTexto("");
    setCargando(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setMensajes((prev) => [
          ...prev,
          { rol: "asistente", texto: "Tu sesión venció. Volvé a iniciar sesión." },
        ]);
        return;
      }

      const res = await fetch("/api/ai/asistente", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ mensaje: limpio, historial, ruta: pathname }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(json?.error || "No se pudo obtener una respuesta.");
      }

      setMensajes((prev) => [...prev, { rol: "asistente", texto: json.respuesta }]);
    } catch (err) {
      setMensajes((prev) => [
        ...prev,
        { rol: "asistente", texto: "No pude responder: " + err.message, error: true },
      ]);
    } finally {
      setCargando(false);
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    enviar();
  }

  return (
    <>
      {!abierto && (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 bg-ink text-paper pl-2.5 pr-4 py-2.5 rounded-full shadow-lg hover:bg-[#333731] transition-colors"
          title="Colito, asistente del ERP"
        >
          <ColitoAvatar size={24} />
          <span className="hidden sm:inline text-sm font-medium">Colito</span>
        </button>
      )}

      {abierto && (
        <div
          role="dialog"
          aria-label="Colito, asistente del ERP"
          className="fixed bottom-0 right-0 sm:bottom-4 sm:right-4 z-40 w-full sm:w-[400px] h-[78vh] sm:h-[min(620px,calc(100vh-2rem))] bg-card border border-line sm:rounded-sm shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-line">
            <div className="flex items-center gap-2 min-w-0">
              <ColitoAvatar size={30} className="shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight">Colito</p>
                <p className="text-[11px] text-[#8A8578] leading-tight">Asistente del ERP</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {mensajes.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMensajes([]);
                    setTexto("");
                  }}
                  className="text-[#8A8578] hover:text-ink transition-colors p-1"
                  aria-label="Empezar de nuevo"
                  title="Empezar de nuevo"
                >
                  <RotateCcw size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setAbierto(false)}
                className="text-[#8A8578] hover:text-ink transition-colors p-1"
                aria-label="Cerrar asistente"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 [scrollbar-width:thin]">
            <div className="flex gap-2">
              <ColitoAvatar size={24} className="shrink-0" />
              <div className="bg-[#F2EEE3] rounded-sm rounded-tl-none px-3 py-2 text-[13px] text-[#3B3A36] max-w-[85%]">
                <Cuerpo texto={BIENVENIDA} onIr={irA} />
              </div>
            </div>

            {mensajes.length === 0 && sugerencias.length > 0 && (
              <div className="flex flex-col items-start gap-1.5 pl-8">
                {sugerencias.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => enviar(s)}
                    disabled={disponible === false}
                    className="text-left text-[12px] text-[#3B5166] border border-line bg-white px-2.5 py-1.5 rounded-sm hover:border-[#C9C2B2] hover:bg-[#F9F7F1] transition-colors disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {disponible === false && (
              <p className="text-[11px] text-[#8A8578] pl-8">
                Colito no está configurado o no tenés acceso. Podés seguir usando el ERP normalmente.
              </p>
            )}

            {mensajes.map((m, i) => (
              <div key={i} className={`flex gap-2 ${m.rol === "usuario" ? "justify-end" : ""}`}>
                {m.rol === "asistente" && (
                  <ColitoAvatar size={24} className="shrink-0" />
                )}
                <div
                  className={
                    m.rol === "usuario"
                      ? "bg-ink text-paper rounded-sm rounded-br-none px-3 py-2 text-[13px] max-w-[85%] whitespace-pre-wrap"
                      : `rounded-sm rounded-tl-none px-3 py-2 text-[13px] max-w-[85%] ${
                          m.error
                            ? "bg-[#FBEDE8] text-[#8A3A1E] border border-[#E9C7B8]"
                            : "bg-[#F2EEE3] text-[#3B3A36]"
                        }`
                  }
                >
                  {m.rol === "usuario" ? m.texto : <Cuerpo texto={m.texto} onIr={irA} />}
                </div>
              </div>
            ))}

            {cargando && (
              <div className="flex gap-2">
                <ColitoAvatar size={24} className="shrink-0" />
                <div className="bg-[#F2EEE3] rounded-sm rounded-tl-none px-3 py-2.5 text-[13px] text-[#8A8578] flex items-center gap-1.5">
                  <Loader2 size={13} className="animate-spin" /> Pensando...
                </div>
              </div>
            )}

            <div ref={finRef} />
          </div>

          {mensajes.some((m) => m.error) && (
            <div className="px-3 py-2 border-t border-line bg-[#F9F7F1]">
              <button
                type="button"
                onClick={probarConexion}
                disabled={diagCargando}
                className="text-[11px] text-[#3B5166] hover:underline disabled:opacity-50"
              >
                {diagCargando ? "Probando conexión..." : "Probar conexión con la IA"}
              </button>
              {diag && <p className="text-[11px] text-[#6B6558] mt-1 break-words">{diag}</p>}
            </div>
          )}

          <form onSubmit={onSubmit} className="border-t border-line p-3 flex items-end gap-2 bg-card">
            <input
              ref={inputRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={disponible === false ? "Colito no disponible" : "Escribí tu duda..."}
              disabled={cargando || disponible === false}
              maxLength={1200}
              className="flex-1 px-3 py-2 bg-white border border-line rounded-sm text-sm text-ink focus:outline-none focus:ring-2 focus:ring-green focus:border-transparent disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={cargando || !texto.trim() || disponible === false}
              className="shrink-0 p-2.5 bg-ink text-paper rounded-sm hover:bg-[#333731] transition-colors disabled:opacity-40"
              aria-label="Enviar consulta"
            >
              <ArrowUp size={16} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
