"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { AuthContext } from "../../lib/AuthContext";
import Nav from "../../components/Nav";
import Footer from "../../components/Footer";
import Asistente from "../../components/Asistente";

export default function ProtectedLayout({ children }) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [session, setSession] = useState(null);
  const [rol, setRol] = useState(undefined);

  async function loadRol(userId) {
    const { data } = await supabase.from("perfiles").select("rol").eq("id", userId).single();
    setRol(data?.rol ?? null);
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        router.replace("/login");
      } else {
        setSession(data.session);
        await loadRol(data.session.user.id);
      }
      setChecking(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      setSession(newSession);
      if (!newSession) {
        router.replace("/login");
      } else {
        await loadRol(newSession.user.id);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [router]);

  if (checking || (session && rol === undefined)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper text-[#6B6558] text-sm">
        Verificando sesión...
      </div>
    );
  }

  if (!session) return null;

  return (
    <AuthContext.Provider value={{ session, rol }}>
      <Nav userEmail={session.user?.email} rol={rol} />
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">{children}</div>
      <Footer />
      <Asistente />
    </AuthContext.Provider>
  );
}
