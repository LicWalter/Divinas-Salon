"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const source = new EventSource("/api/agenda");
    let cambio = false;
    const refrescar = () => {
      if (
        cambio &&
        document.visibilityState === "visible" &&
        !document.querySelector("dialog[open], input:focus, textarea:focus")
      ) {
        cambio = false;
        router.refresh();
      }
    };
    source.onmessage = (event) => {
      if (event.data === "login") {
        source.close();
        router.refresh();
        return;
      }
      cambio = true;
      refrescar();
    };
    let abierto = false;
    source.onopen = () => {
      if (abierto) {
        cambio = true;
        refrescar();
      }
      abierto = true;
    };
    const timer = setInterval(() => {
      if (source.readyState !== EventSource.OPEN) cambio = true;
      refrescar();
    }, 5000);
    return () => {
      source.close();
      clearInterval(timer);
    };
  }, [router]);
  return null;
}
