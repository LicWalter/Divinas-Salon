import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createHmac, randomUUID } from "node:crypto";
const key = readFileSync(".local/jobs.key", "utf8");
const mac = (secret: string, text: string) =>
  createHmac("sha256", secret).update(text).digest("hex");
test("Programador local firmado, vencimiento y repetición sin consumir avisos ajenos", async ({
  request,
}) => {
  const data = JSON.stringify({ id: randomUUID(), scope: randomUUID() });
  const post = (ts: number, signature = mac(key, ts + "." + data)) =>
    request.post("/api/internal/recordatorios", {
      data,
      headers: { "x-signature": signature, "x-timestamp": String(ts) },
    });
  const now = Math.floor(Date.now() / 1000);
  expect((await post(now, "incorrecta")).status()).toBe(401);
  expect((await post(now - 360)).status()).toBe(401);
  expect(await (await post(now)).json()).toEqual({
    simulados: 0,
    omitidos: 0,
    fallidos: 0,
  });
  expect((await post(now)).status()).toBe(409);
});
test("Webhooks locales de Meta y Resend con firma y deduplicación", async ({
  request,
}) => {
  const id = randomUUID(),
    ts = String(Math.floor(Date.now() / 1000));
  const meta = JSON.stringify({
    entry: [
      { changes: [{ value: { statuses: [{ id, status: "delivered" }] } }] },
    ],
  });
  const mail = JSON.stringify({ type: "email.delivered" });
  const signature = createHmac("sha256", "resend-" + key)
    .update(id + "." + ts + "." + mail)
    .digest("base64");
  for (const [canal, data, headers] of [
    [
      "whatsapp",
      meta,
      { "x-hub-signature-256": "sha256=" + mac("meta-" + key, meta) },
    ],
    [
      "resend",
      mail,
      {
        "svix-id": id,
        "svix-timestamp": ts,
        "svix-signature": "v1," + signature,
      },
    ],
  ] as [string, string, Record<string, string>][]) {
    const post = (text: string) =>
      request.post("/api/webhooks/" + canal, { data: text, headers });
    expect((await post(data + " ")).status()).toBe(401);
    expect(await (await post(data)).json()).toEqual({ procesados: 1 });
    expect(await (await post(data)).json()).toEqual({ procesados: 0 });
  }
});
