import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as esperar } from "node:timers/promises";
const key = readFileSync(".local/jobs.key", "utf8");
const suscripciones = process.argv.includes("--suscripciones");
const watch = process.argv.includes("--watch");
do {
  const ts = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({
    id: randomUUID(),
    ...(suscripciones ? { job: "subscriptions" } : {}),
    fallo: process.argv.includes(
      suscripciones ? "--fallo" : "--fallo-whatsapp",
    ),
  });
  const signature = createHmac("sha256", key)
    .update(ts + "." + body)
    .digest("hex");
  try {
    const res = await fetch(
      "http://127.0.0.1:3017/api/internal/" +
        (suscripciones ? "suscripciones" : "recordatorios"),
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
        body,
        headers: {
          "Content-Type": "application/json",
          "x-signature": signature,
          "x-timestamp": ts,
        },
      },
    );
    if (!res.ok) throw Error();
    console.log("Simulación local", await res.json());
  } catch {
    console.error("No se pudo procesar la cola local. Verifica la demo.");
    if (!watch) process.exitCode = 1;
  }
  if (watch) await esperar(60000);
} while (watch);
