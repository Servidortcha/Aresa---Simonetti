"use client";

import { useEffect, useRef, useState } from "react";

// Borrador automático en el dispositivo: guarda el contenido de un
// formulario cada 700 ms y lo devuelve al reabrirlo. Pensado para obra,
// donde la señal se corta. No reemplaza al guardado en el servidor.
export function useBorrador(clave, datos, { habilitado = true, onRestaurar } = {}) {
  const [recuperado, setRecuperado] = useState(false);
  const restauradoRef = useRef(false);
  const ultimoRef = useRef("");
  const restaurarRef = useRef(onRestaurar);
  restaurarRef.current = onRestaurar;

  useEffect(() => {
    if (!habilitado || restauradoRef.current) return;
    restauradoRef.current = true;
    try {
      const crudo = localStorage.getItem(clave);
      if (!crudo) return;
      const guardado = JSON.parse(crudo);
      if (!guardado?.datos) return;
      restaurarRef.current?.(guardado.datos);
      setRecuperado(true);
    } catch {
      // Borrador ilegible: se ignora y se empieza de cero.
    }
  }, [habilitado, clave]);

  useEffect(() => {
    if (!habilitado) return;
    const timer = setTimeout(() => {
      try {
        const json = JSON.stringify({ datos, at: Date.now() });
        if (json === ultimoRef.current) return;
        ultimoRef.current = json;
        localStorage.setItem(clave, json);
      } catch {
        // Sin espacio o modo privado: no se interrumpe la carga.
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [clave, datos, habilitado]);

  function limpiarBorrador() {
    try {
      localStorage.removeItem(clave);
    } catch {
      // nada
    }
    ultimoRef.current = "";
    setRecuperado(false);
  }

  return { recuperado, limpiarBorrador };
}
