"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minus, Plus, RotateCcw, X, Ruler } from "lucide-react";
import { parsearDxf } from "../lib/dxf";

const MAX_BYTES = 12 * 1024 * 1024;
const MAX_PUNTOS = 45000;

function clampZoom(z) {
  return Math.min(60, Math.max(0.4, z));
}

function Lienzo({ datos, alto = 170, onMedidas, nombre }) {
  const svgRef = useRef(null);
  const dragRef = useRef(null);

  // Normalizamos a coordenadas de pantalla: origen abajo-izquierda del
  // dibujo, eje Y hacia abajo (SVG), en unidades del archivo.
  const base = useMemo(() => {
    const b = datos.bounds;
    const ancho = Math.max(b.ancho, 1e-6);
    const altoD = Math.max(b.alto, 1e-6);

    const stride = Math.max(1, Math.ceil(datos.totalPuntos / MAX_PUNTOS));

    const paths = datos.polilineas.map((p) => {
      const puntos = stride > 1 ? p.puntos.filter((_, i) => i % stride === 0 || i === p.puntos.length - 1) : p.puntos;
      let d = "";
      puntos.forEach(([x, y], i) => {
        const px = (x - b.minX).toFixed(2);
        const py = (b.maxY - y).toFixed(2);
        d += (i === 0 ? "M" : "L") + px + " " + py + " ";
      });
      if (p.cerrada) d += "Z";
      return d;
    });

    return { paths, ancho, alto: altoD, cx: ancho / 2, cy: altoD / 2 };
  }, [datos]);

  const [vista, setVista] = useState(null);
  const actual = vista || { z: 1, cx: base.cx, cy: base.cy };

  useEffect(() => {
    setVista(null);
  }, [datos]);

  const w = base.ancho / actual.z;
  const h = base.alto / actual.z;

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    function onWheel(e) {
      e.preventDefault();
      setVista((prev) => {
        const v = prev || { z: 1, cx: base.cx, cy: base.cy };
        return { ...v, z: clampZoom(v.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)) };
      });
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [base]);

  function onPointerDown(e) {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY };
  }

  function onPointerMove(e) {
    if (!dragRef.current) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = w / rect.width;
    const dx = (e.clientX - dragRef.current.x) * factor;
    const dy = (e.clientY - dragRef.current.y) * factor;
    dragRef.current = { x: e.clientX, y: e.clientY };
    setVista((prev) => {
      const v = prev || { z: 1, cx: base.cx, cy: base.cy };
      return { ...v, cx: v.cx - dx, cy: v.cy - dy };
    });
  }

  function soltar() {
    dragRef.current = null;
  }

  const largoMm = datos.bounds.ancho * datos.factorMm;
  const anchoMm = datos.bounds.alto * datos.factorMm;
  const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString("es-AR");

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`${actual.cx - w / 2} ${actual.cy - h / 2} ${w} ${h}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full bg-white border border-line rounded-sm cursor-grab active:cursor-grabbing select-none"
        style={{ height: typeof alto === "number" ? `${alto}px` : alto, touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={soltar}
        onPointerLeave={soltar}
      >
        {base.paths.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="#2E6F9E"
            strokeWidth={1.2}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </svg>

      <div className="absolute top-1.5 right-1.5 flex gap-1">
        <button
          type="button"
          onClick={() => setVista({ ...actual, z: clampZoom(actual.z / 1.3) })}
          className="bg-white/90 border border-line rounded-sm p-1 text-[#6B6558] hover:text-ink"
          title="Alejar"
        >
          <Minus size={13} />
        </button>
        <button
          type="button"
          onClick={() => setVista({ ...actual, z: clampZoom(actual.z * 1.3) })}
          className="bg-white/90 border border-line rounded-sm p-1 text-[#6B6558] hover:text-ink"
          title="Acercar"
        >
          <Plus size={13} />
        </button>
        <button
          type="button"
          onClick={() => setVista(null)}
          className="bg-white/90 border border-line rounded-sm p-1 text-[#6B6558] hover:text-ink"
          title="Ajustar a la pantalla"
        >
          <RotateCcw size={13} />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 mt-1 flex-wrap">
        <span className="text-[10px] font-mono text-[#8A8578]">
          {fmt(largoMm)} × {fmt(anchoMm)} mm · arrastrá para mover, rueda para zoom
        </span>
        {onMedidas && (
          <button
            type="button"
            onClick={() => onMedidas(Math.round(largoMm * 10) / 10, Math.round(anchoMm * 10) / 10)}
            className="inline-flex items-center gap-1 text-[11px] text-[#2E6F9E] hover:underline"
            title={`Cargar ${fmt(largoMm)} × ${fmt(anchoMm)} mm en largo y ancho`}
          >
            <Ruler size={12} /> Usar estas medidas
          </button>
        )}
      </div>
      {nombre && <span className="sr-only">{nombre}</span>}
    </div>
  );
}

export default function DxfViewer({ file, url, nombre, alto = 170, onMedidas }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [grande, setGrande] = useState(false);

  useEffect(() => {
    let activo = true;
    setCargando(true);
    setError(null);
    setDatos(null);

    async function cargar() {
      try {
        let texto;
        if (file) {
          if (file.size > MAX_BYTES) {
            throw new Error("El archivo supera los 12 MB, no se puede previsualizar.");
          }
          texto = await file.text();
        } else if (url) {
          const res = await fetch(url);
          if (!res.ok) throw new Error("No se pudo descargar el archivo (" + res.status + ").");
          texto = await res.text();
        } else {
          throw new Error("No hay archivo para mostrar.");
        }

        const parseado = parsearDxf(texto);
        if (parseado.vacio) {
          throw new Error("No se encontraron geometrías para dibujar. Puede usar bloques o referencias externas.");
        }
        if (activo) setDatos(parseado);
      } catch (err) {
        if (activo) setError(err.message || "No se pudo leer el DXF.");
      } finally {
        if (activo) setCargando(false);
      }
    }

    cargar();
    return () => {
      activo = false;
    };
  }, [file, url]);

  if (cargando) {
    return <p className="text-[11px] text-[#8A8578] mt-1.5">Generando vista previa...</p>;
  }

  if (error) {
    return <p className="text-[11px] text-[#8A8578] mt-1.5">Sin vista previa: {error}</p>;
  }

  return (
    <div className="mt-1.5">
      <div className="relative">
        <Lienzo datos={datos} alto={alto} onMedidas={onMedidas} nombre={nombre} />
        <button
          type="button"
          onClick={() => setGrande(true)}
          className="absolute top-1.5 left-1.5 bg-white/90 border border-line rounded-sm p-1 text-[#6B6558] hover:text-ink"
          title="Ampliar visor"
        >
          <Maximize2 size={13} />
        </button>
      </div>

      {grande && (
        <div
          className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4"
          onClick={() => setGrande(false)}
        >
          <div
            className="bg-card w-full max-w-4xl rounded-sm border border-line shadow-2xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="font-display text-lg font-semibold truncate">{nombre || "Vista previa DXF"}</h3>
              <button
                type="button"
                onClick={() => setGrande(false)}
                className="text-[#8A8578] hover:text-ink shrink-0"
                aria-label="Cerrar visor"
              >
                <X size={18} />
              </button>
            </div>
            <Lienzo datos={datos} alto="65vh" onMedidas={onMedidas} nombre={nombre} />
          </div>
        </div>
      )}
    </div>
  );
}
