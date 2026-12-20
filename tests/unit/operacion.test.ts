import { test, expect, vi } from "vitest";
import { onRequestError } from "@/instrumentation";
import manifest from "@/app/manifest";
test("21 · el acceso instalado abre el panel", () => {
  expect(manifest()).toMatchObject({
    start_url: "/agenda",
    display: "standalone",
  });
});
test("23 · los errores no reproducen mensajes, consultas ni cabeceras", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await onRequestError(
      new Error("privado"),
      {
        path: "/agenda?cliente=privado",
        method: "GET",
        headers: { cookie: "privado" },
      },
      {
        revalidateReason: undefined,
        routerKind: "App Router",
        routePath: "/agenda",
        routeType: "render",
      },
    );
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.parse(log.mock.calls[0][0])).toEqual({
      evento: "error_servidor",
      tipo: "render",
      fecha: expect.any(String),
    });
  } finally {
    log.mockRestore();
  }
});
