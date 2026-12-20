import { test, expect } from "vitest";
import {
  normalizar,
  cuenta,
  negocio,
  reservados,
  secciones,
} from "@/features/acceso/reglas";
test("Nombres de salón, acentos y rutas reservadas", () => {
  expect(normalizar("  Salón María & José  ")).toBe("salon-maria-jose");
  const datos = { title: "Mi salón", person: "Walter" };
  for (const slug of [
    ...reservados,
    "a",
    "Mi-Casa",
    "casa--dos",
    "../login",
    "uno/otro",
    "-salon",
  ]) {
    expect(negocio.safeParse({ ...datos, slug }).success).toBe(false);
  }
  expect(negocio.safeParse({ ...datos, slug: "casa-dos" }).success).toBe(true);
});
test("Validación del registro y navegación por rol", () => {
  expect(
    cuenta.safeParse({ email: "test@example.test", password: "corta" }).success,
  ).toBe(false);
  expect(
    cuenta.safeParse({ email: "test@example.test", password: "🌷".repeat(20) })
      .success,
  ).toBe(false);
  expect(secciones.stylist).toEqual(["Agenda", "Comisiones"]);
  expect(secciones.manager).not.toContain("Equipo");
  expect(secciones.owner).toContain("Equipo");
});
