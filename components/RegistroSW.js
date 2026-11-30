"use client";

import { useEffect } from "react";

export default function RegistroSW() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Si el navegador no lo permite, la app sigue funcionando online.
    });
  }, []);

  return null;
}
