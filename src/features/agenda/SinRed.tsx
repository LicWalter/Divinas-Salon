"use client";
import { useEffect, useState } from "react";
export function SinRed({
  owner,
  day,
  rows,
}: {
  owner: string;
  day: string;
  rows: string[] | null;
}) {
  const [message, set] = useState("");
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let active = true;
    const clear = () => sessionStorage.removeItem("salonya-day");
    const channel = new BroadcastChannel("salonya-exit");
    channel.onmessage = clear;
    function exit() {
      clear();
      channel.postMessage("exit");
    }
    const form = document.getElementById("salir");
    form?.addEventListener("submit", exit);
    async function prepare() {
      const prev = sessionStorage.getItem("salonya-day");
      if (prev && JSON.parse(prev).owner !== owner) clear();
      document.cookie = "salonya_view=" + owner + "; Path=/; SameSite=Strict";
      await navigator.serviceWorker.register("/salonya-sw.js", {
        scope: "/agenda",
      });
      await navigator.serviceWorker.ready;
      if (!active || !rows) return;
      sessionStorage.setItem(
        "salonya-day",
        JSON.stringify({ owner, day, rows, time: Date.now() }),
      );
      set("Horario de hoy disponible sin conexión en esta pestaña");
    }
    prepare().catch(() => {
      if (active) set("Sin copia local disponible");
    });
    return () => {
      active = false;
      channel.close();
      form?.removeEventListener("submit", exit);
    };
  }, [owner, day, rows]);
  return rows ? <small role="status">{message}</small> : null;
}
