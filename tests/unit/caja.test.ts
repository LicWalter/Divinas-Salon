import { test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { venta, producto, cierre, sumar } from "@/features/caja/modelo";
test("Venta sin precios del cliente y pago en pesos enteros", () => {
  const item = { id: randomUUID(), qty: 2, revision: 1 },
    v = { id: randomUUID(), cart: [item], paid: { cash: 100, nequi: 500 } };
  expect(venta.safeParse(v).success).toBe(true);
  expect(sumar(v.paid)).toBe(600);
  for (const cart of [
    [item, item],
    [{ ...item, price: 1 }],
    [{ ...item, qty: -2 }],
    [{ ...item, qty: 1.1 }],
  ])
    expect(venta.safeParse({ ...v, cart }).success).toBe(false);
  for (const paid of [
    {},
    { cash: -1 },
    { card: 0 },
    { transfer: 0.1 },
    { fake: 3000 },
  ])
    expect(venta.safeParse({ ...v, paid }).success).toBe(false);
});
test("El cierre exige los cuatro medios y el inventario nunca es negativo", () => {
  expect(
    cierre.safeParse({ day: "2026-12-12", counts: { cash: 300 } }).success,
  ).toBe(false);
  const p = {
    id: null,
    name: "Gel",
    price: 5000,
    stock: 0,
    revision: 0,
    active: true,
  };
  expect(producto.safeParse(p).success).toBe(true);
  expect(producto.safeParse({ ...p, stock: -1 }).success).toBe(false);
});
