"use client";

import { useEffect, useState } from "react";

// true cuando el dispositivo no tiene red. Se usa para marcar el estado
// en la barra superior (y en el aviso de la cola offline).
export function useSinConexion() {
  const [sinConexion, setSinConexion] = useState(false);

  useEffect(() => {
    setSinConexion(!navigator.onLine);
    const alConectar = () => setSinConexion(false);
    const alCortar = () => setSinConexion(true);
    window.addEventListener("online", alConectar);
    window.addEventListener("offline", alCortar);
    return () => {
      window.removeEventListener("online", alConectar);
      window.removeEventListener("offline", alCortar);
    };
  }, []);

  return sinConexion;
}
