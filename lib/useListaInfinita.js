"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Listados largos: trae de a tandas desde Supabase en vez de la tabla
// entera. `construirConsulta` debe ser SÍNCRONA y devolver una query de
// supabase-js con count: "exact" y el orden ya aplicado; el hook agrega el
// .range(). Si es async, el await de JS aplane la promesa y ejecuta la
// query sola: ya no tiene .range() y la lista queda en "Cargando...".
export function useListaInfinita({ construirConsulta, porPagina = 50, dependencias = [] }) {
  const [filas, setFilas] = useState([]);
  const [total, setTotal] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [error, setError] = useState(null);

  const consultaRef = useRef(construirConsulta);
  consultaRef.current = construirConsulta;
  const paginaRef = useRef(0);
  const pedidoRef = useRef(0);

  const cargar = useCallback(
    async (anexar) => {
      const pedido = ++pedidoRef.current;
      if (anexar) setCargandoMas(true);
      else setCargando(true);
      setError(null);

      const pagina = anexar ? paginaRef.current + 1 : 0;
      const desde = pagina * porPagina;
      const vigente = () => pedido === pedidoRef.current;

      try {
        // `construirConsulta` puede devolver la query directa (función
        // síncrona) o una promesa que la resuelve (función async, como la de
        // Movimientos que primero busca los insumos por nombre). Las queries
        // de supabase son thenables: por eso solo la esperamos si no trae
        // `.range()`, o sea, si es una promesa y no la query.
        let consulta = consultaRef.current();
        if (consulta && typeof consulta.range !== "function") consulta = await consulta;

        const { data, error: err, count } = await consulta.range(desde, desde + porPagina - 1);
        if (!vigente()) return; // llegó una respuesta vieja

        if (err) {
          setError(err.message);
        } else {
          paginaRef.current = pagina;
          setFilas((prev) => (anexar ? [...prev, ...(data || [])] : data || []));
          setTotal(count || 0);
        }
      } catch (e) {
        // Si algo falla, se muestra el error en vez de quedar en "Cargando...".
        if (vigente()) setError(e?.message || "No se pudo cargar la lista.");
      } finally {
        if (vigente()) {
          setCargando(false);
          setCargandoMas(false);
        }
      }
    },
    [porPagina]
  );

  useEffect(() => {
    paginaRef.current = 0;
    cargar(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencias);

  const recargar = useCallback(() => cargar(false), [cargar]);
  const cargarMas = useCallback(() => cargar(true), [cargar]);

  return {
    filas,
    total,
    cargando,
    cargandoMas,
    error,
    recargar,
    cargarMas,
    hayMas: filas.length < total,
  };
}
