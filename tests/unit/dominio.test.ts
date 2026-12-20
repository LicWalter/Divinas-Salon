import { test, expect } from "vitest";
import { comision, pesos, tiempo } from "@/lib/dinero";
import { fecha, avanzar, hora } from "@/lib/fechas";
import {
  catalogoFiltrado,
  seleccion,
  telefono,
  nuevaCita,
} from "@/features/reservas";
import catalogo from "@/config/catalogo.json";
test("Comisión en puntos básicos con redondeo al peso", () => {
  expect(comision(35001, 5000)).toBe(17501);
  expect(comision(40000, 4000)).toBe(16000);
  expect(() => comision(15.5, 4000)).toThrow();
  expect(() => comision(20, 10001)).toThrow();
  expect(pesos(140000)).toBe("$140.000");
});
test("Conversión a Cali y año nuevo", () => {
  expect(fecha(new Date("2027-01-01T04:59:00Z"))).toBe("2026-12-31");
  expect(hora("2027-01-01T05:00:00Z")).toBe("00:00");
  expect(avanzar("2026-12-31", 1)).toBe("2027-01-01");
  expect(tiempo(90)).toBe("1 h 30 min");
});
test("Catálogo y servicios de consulta", () => {
  expect(
    catalogoFiltrado(catalogo, "Todos", "unas").map((s) => s.id),
  ).toContain("gel");
  expect(catalogoFiltrado(catalogo, "Cabello", "peinado")[0].consult).toBe(
    true,
  );
  expect(catalogoFiltrado(catalogo, "Estética", "corte")).toHaveLength(0);
});
test("Celular y consentimiento", () => {
  expect(telefono.parse("300 000 0000")).toBe("+573000000000");
  expect(telefono.safeParse("123").success).toBe(false);
  const payload = {
    name: "Prueba",
    phone: "3000000000",
    time: new Date().toISOString(),
    items: [{ id: "gel", member: null }],
    key: crypto.randomUUID(),
    token: crypto.randomUUID(),
  };
  expect(nuevaCita.safeParse(payload).success).toBe(false);
  expect(nuevaCita.safeParse({ ...payload, consent: true }).success).toBe(true);
  expect(
    seleccion.safeParse([...payload.items, ...payload.items]).success,
  ).toBe(false);
});
