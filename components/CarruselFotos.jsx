"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X, ImageOff } from "lucide-react";

// Carrusel de fotos a pantalla completa: flechas para moverse,
// teclado (← → Esc), miniaturas abajo y contador "foto 2 de 5".
// Se usa con:
//   {carrusel && <CarruselFotos fotos={carrusel.fotos} inicio={carrusel.indice} onCerrar={() => setCarrusel(null)} />}
export default function CarruselFotos({ fotos, inicio = 0, onCerrar }) {
  const [i, setI] = useState(Math.max(0, Math.min(inicio, (fotos || []).length - 1)));
  const [error, setError] = useState(false);
  const lista = fotos || [];
  const total = lista.length;

  function ir(delta) {
    setError(false);
    setI((prev) => (prev + delta + total) % total);
  }

  useEffect(() => {
    function tecla(e) {
      if (e.key === "Escape") onCerrar?.();
      if (e.key === "ArrowRight") ir(1);
      if (e.key === "ArrowLeft") ir(-1);
    }
    window.addEventListener("keydown", tecla);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, onCerrar]);

  if (!total) return null;
  const foto = lista[i];

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/90 flex flex-col"
      onClick={onCerrar}
      role="dialog"
      aria-modal="true"
      aria-label="Fotos del parte"
    >
      {/* Barra superior */}
      <div className="flex items-center justify-between px-4 py-3 text-white/90 shrink-0" onClick={(e) => e.stopPropagation()}>
        <span className="text-sm">
          Foto <span className="font-medium">{i + 1}</span> de {total}
          {foto?.name ? <span className="text-white/50 ml-2 hidden sm:inline">{foto.name}</span> : null}
        </span>
        <button
          onClick={onCerrar}
          className="p-1.5 rounded-full hover:bg-white/15"
          aria-label="Cerrar"
          title="Cerrar (Esc)"
        >
          <X size={20} />
        </button>
      </div>

      {/* Imagen */}
      <div className="flex-1 min-h-0 flex items-center justify-center px-2 sm:px-14" onClick={(e) => e.stopPropagation()}>
        {total > 1 && (
          <button
            onClick={() => ir(-1)}
            className="p-2 mr-2 rounded-full bg-white/10 hover:bg-white/25 text-white shrink-0"
            aria-label="Foto anterior"
            title="Anterior (←)"
          >
            <ChevronLeft size={28} />
          </button>
        )}

        <div className="flex-1 min-w-0 flex items-center justify-center">
          {error ? (
            <div className="flex flex-col items-center gap-2 text-white/70 text-sm">
              <ImageOff size={40} />
              No se pudo cargar la foto.
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={foto.url}
              src={foto.url}
              alt={foto.name || `Foto ${i + 1}`}
              className="max-h-[75vh] max-w-full object-contain select-none"
              onError={() => setError(true)}
            />
          )}
        </div>

        {total > 1 && (
          <button
            onClick={() => ir(1)}
            className="p-2 ml-2 rounded-full bg-white/10 hover:bg-white/25 text-white shrink-0"
            aria-label="Foto siguiente"
            title="Siguiente (→)"
          >
            <ChevronRight size={28} />
          </button>
        )}
      </div>

      {/* Miniaturas */}
      {total > 1 && (
        <div
          className="flex gap-2 justify-center overflow-x-auto px-4 py-3 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {lista.map((f, idx) => (
            <button
              key={idx}
              onClick={() => {
                setError(false);
                setI(idx);
              }}
              className={`shrink-0 rounded-sm overflow-hidden border-2 transition ${
                idx === i ? "border-white" : "border-transparent opacity-50 hover:opacity-100"
              }`}
              aria-label={`Ir a la foto ${idx + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt="" className="h-12 w-12 object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
