"use client";

import { useEffect, useRef, useState } from "react";
import { WifiOff, CloudUpload, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { contarPendientes, escucharCola, escucharSincronizada, sincronizarCola } from "../lib/offline/cola";

// Barrita bajo la navegación: avisa si no hay red y muestra cuántos cambios
// quedaron guardados en el dispositivo, con botón para subirlos ya.
export default function AvisoOffline() {
  const { session } = useAuth();
  const usuario = session?.user?.email || null;
  const [online, setOnline] = useState(true);
  const [pendientes, setPendientes] = useState(0);
  const [subiendo, setSubiendo] = useState(false);
  const [mensaje, setMensaje] = useState(null); // { tipo: "ok" | "error", texto }
  const temporizadorRef = useRef(null);

  async function sincronizar() {
    if (!usuario || subiendo) return;
    setSubiendo(true);
    setMensaje(null);
    try {
      const r = await sincronizarCola({ usuario });
      if (r?.fallo) {
        setMensaje({ tipo: "error", texto: `No se pudo subir: ${r.fallo}. Se reintenta solo.` });
      } else if (r?.subidos > 0) {
        setMensaje({ tipo: "ok", texto: `${r.subidos} cambio${r.subidos > 1 ? "s" : ""} subido${r.subidos > 1 ? "s" : ""} al servidor.` });
        clearTimeout(temporizadorRef.current);
        temporizadorRef.current = setTimeout(() => setMensaje(null), 5000);
      }
    } catch (e) {
      setMensaje({ tipo: "error", texto: `No se pudo subir: ${e?.message || e}. Se reintenta solo.` });
    } finally {
      setSubiendo(false);
    }
  }

  const sincronizarRef = useRef(sincronizar);
  sincronizarRef.current = sincronizar;

  useEffect(() => {
    setOnline(navigator.onLine);
    const refrescar = () => {
      contarPendientes(usuario).then((n) => setPendientes(n)).catch(() => {});
    };
    refrescar();

    const alVolver = () => {
      setOnline(true);
      sincronizarRef.current();
    };
    const alCortar = () => setOnline(false);
    window.addEventListener("online", alVolver);
    window.addEventListener("offline", alCortar);
    const offCola = escucharCola(refrescar);
    const offSubida = escucharSincronizada(refrescar);
    return () => {
      window.removeEventListener("online", alVolver);
      window.removeEventListener("offline", alCortar);
      offCola();
      offSubida();
      clearTimeout(temporizadorRef.current);
    };
  }, [usuario]);

  // Al entrar con red (o cambiar de usuario), subimos lo que quedó guardado.
  useEffect(() => {
    if (!navigator.onLine) return;
    const t = setTimeout(() => sincronizarRef.current(), 800);
    return () => clearTimeout(t);
  }, [usuario]);

  if (online && !pendientes && !mensaje) return null;

  const sinRed = !online;
  return (
    <div
      className={`px-4 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] border-b ${
        sinRed ? "bg-[#FBE9D7] text-[#8A4B12] border-[#EBC9A0]" : "bg-[#EAF0E4] text-[#3D5A2E] border-[#B9CBA9]"
      }`}
    >
      {sinRed ? (
        <>
          <WifiOff size={14} className="shrink-0" />
          <span>
            Sin conexión. Lo que guardes queda en este dispositivo
            {pendientes > 0 ? ` (${pendientes} cambio${pendientes !== 1 ? "s" : ""} esperando)` : ""} y se sube solo cuando vuelva la red.
          </span>
        </>
      ) : (
        <>
          <CloudUpload size={14} className="shrink-0" />
          <span>
            {pendientes} cambio{pendientes !== 1 ? "s" : ""} sin subir.
          </span>
          <button onClick={sincronizar} disabled={subiendo} className="underline font-medium disabled:opacity-60 inline-flex items-center gap-1">
            {subiendo && <Loader2 size={12} className="animate-spin" />} Subir ahora
          </button>
        </>
      )}
      {mensaje && (
        <span className={`inline-flex items-center gap-1 ${mensaje.tipo === "ok" ? "" : "text-[#A33B1F]"}`}>
          {mensaje.tipo === "ok" ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
          {mensaje.texto}
        </span>
      )}
    </div>
  );
}
