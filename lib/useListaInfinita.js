"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Listados largos: trae de a tandas desde Supabase en vez de la tabla
// entera. `construirConsulta` debe devolver una query de supabase-js con
// count: "exact" y el orden ya aplicado; el hook agrega el .range().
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

      // OJO: no usar await acá. Las consultas de supabase-js son thenables,
      // así que `await consulta` la EJECUTA y devuelve el resultado, no la
      // consulta. Si la esperamos, el .range() de abajo ya no existe y la
      // lista queda colgada en "Cargando...".
      const consulta = consultaRef.current();
      const { data, error: err, count } = await consulta.range(desde, desde + porPagina - 1);

      if (pedido !== pedidoRef.current) return; // llegó una respuesta vieja

      if (err) {
        setError(err.message);
      } else {
        paginaRef.current = pagina;
        setFilas((prev) => (anexar ? [...prev, ...(data || [])] : data || []));
        setTotal(count || 0);
      }

      setCargando(false);
      setCargandoMas(false);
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
