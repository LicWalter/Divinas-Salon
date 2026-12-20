import { expect, test } from "vitest";
import { seleccion } from "@/features/reservas";
import { datosServicio } from "@/features/servicios/modelo";
const datos = {
  name: "  Ritual  ",
  category: "Spa",
  description: "",
  price: "45000",
  duration: "60",
  deposit: "",
  order: "10",
  consult: false,
};
test("El catálogo valida pesos enteros, anticipo y duración", () => {
  expect(datosServicio.parse(datos)).toMatchObject({
    name: "Ritual",
    price: 45000,
    deposit: null,
  });
  for (const cambio of [
    { price: "0" },
    { price: "1e5" },
    { price: "45000.01" },
    { deposit: "45001" },
    { deposit: "-2" },
    { duration: "721" },
    { duration: "4" },
    { category: "   " },
    { category: "Todos" },
    { name: " " },
  ])
    expect(datosServicio.safeParse({ ...datos, ...cambio }).success).toBe(
      false,
    );
});
test("La selección acepta servicios nuevos y rechaza precios del cliente", () => {
  const item = { id: crypto.randomUUID(), member: null };
  expect(seleccion.safeParse([item]).success).toBe(true);
  expect(seleccion.safeParse([{ ...item, id: "gel", price: 1 }]).success).toBe(
    false,
  );
});
