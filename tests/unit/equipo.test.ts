import { test, expect } from "vitest";
import { porcentaje, operacion } from "@/features/equipo/modelo";
test("Los porcentajes se convierten exactamente a puntos básicos y se distingue cero de heredar", () => {
  expect(porcentaje.parse("41,05")).toBe(4105);
  expect(porcentaje.parse("0.01")).toBe(1);
  for (const valor of ["100.01", "-1", "2e1", "2.345"])
    expect(porcentaje.safeParse(valor).success).toBe(false);
  const input = {
    tipo: "guardar",
    nombre: "Prueba",
    id: crypto.randomUUID(),
    base: "40",
    revision: 1,
    servicios: [{ id: "gel", price: "", commission: "0" }],
  };
  expect(operacion.parse(input)).toMatchObject({
    base: 4000,
    servicios: [{ price: null, commission: 0 }],
  });
  expect(operacion.safeParse({ ...input, role: "owner" }).success).toBe(false);
});
