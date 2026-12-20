import { z } from "zod";
export const medios = {
  cash: "Efectivo",
  nequi: "Nequi",
  transfer: "Transferencia",
  card: "Tarjeta",
};
export const metodos = Object.keys(medios) as (keyof typeof medios)[];
export type Importes = Record<keyof typeof medios, number>;
export type Producto = {
  id: string;
  name: string;
  stock: number;
  price_cop: number;
  revision: number;
  is_active: boolean;
};
export type Resumen = {
  total: number;
  sales: number;
  products: number;
  commission: number;
  methods: Importes;
  professionals: {
    member_id: string;
    name: string;
    amount: number;
    commission: number;
  }[];
};
export type Recibo = {
  id: string;
  closed_at: string;
  total_cop: number;
  lines: {
    label: string;
    quantity: number;
    amount: number;
    professional: string | null;
  }[];
  payments: Partial<Importes>;
};
const pesos = z.int().min(0).max(2147483647);
const valor = z.int().nonnegative();
export const cierre = z.strictObject({
  day: z.iso.date(),
  counts: z.strictObject({
    cash: valor,
    nequi: valor,
    card: valor,
    transfer: valor,
  }),
});
export const producto = z.strictObject({
  id: z.uuid().nullable(),
  revision: z.int().nonnegative(),
  name: z.string().trim().min(2).max(80),
  price: z.int().min(1).max(10000000),
  stock: z.int().min(0).max(1000000),
  active: z.boolean(),
});
export const venta = z.strictObject({
  id: z.uuid(),
  cart: z
    .array(
      z.strictObject({
        id: z.uuid(),
        qty: z.int().min(1).max(999),
        revision: z.int().positive(),
      }),
    )
    .max(50)
    .refine((a) => new Set(a.map((i) => i.id)).size === a.length),
  paid: z
    .strictObject({
      cash: pesos.optional(),
      nequi: pesos.optional(),
      transfer: pesos.optional(),
      card: pesos.optional(),
    })
    .refine(
      (o) =>
        Object.keys(o).length > 0 && Object.values(o).every((n) => n && n > 0),
    ),
});
export const sumar = (montos: Partial<Importes>) =>
  metodos.reduce((s, m) => s + (montos[m] ?? 0), 0);
