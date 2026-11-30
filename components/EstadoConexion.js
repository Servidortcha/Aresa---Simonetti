"use client";

import { useEffect, useState } from "react";

export default function EstadoConexion() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const alVolver = () => setOnline(true);
    const alCortar = () => setOnline(false);
    window.addEventListener("online", alVolver);
    window.addEventListener("offline", alCortar);
    return () => {
      window.removeEventListener("online", alVolver);
      window.removeEventListener("offline", alCortar);
    };
  }, []);

  if (online) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[80] max-w-[260px] bg-[#B25A1E] text-white text-[11px] leading-snug px-3 py-2 rounded-sm shadow-lg">
      Sin conexión. Lo que cargues queda guardado como borrador en este dispositivo.
    </div>
  );
}
