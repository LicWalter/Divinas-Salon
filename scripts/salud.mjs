import { setTimeout as esperar } from "node:timers/promises";
const watch = process.argv.includes("--watch");
do {
  const inicio = Date.now();
  const ok = await fetch("http://127.0.0.1:3017/api/salud", {
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  })
    .then(async (r) => r.ok && (await r.json()).estado === "disponible")
    .catch(() => false);
  console.log(
    JSON.stringify({
      evento: ok ? "salud" : "alerta_indisponibilidad",
      ms: Date.now() - inicio,
      fecha: new Date().toISOString(),
    }),
  );
  if (!watch && !ok) process.exitCode = 1;
  if (watch) await esperar(60000);
} while (watch);
