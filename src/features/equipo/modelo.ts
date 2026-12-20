import { z } from "zod";
import { persona, type Rol } from "@/features/acceso/reglas";
import { idServicio } from "@/features/servicios/modelo";
export type Integrante = {
  id: string;
  display_name: string;
  role: Rol;
  is_active: boolean;
  commission_default_bps: number;
  revision: number;
  schedule_revision: number;
};
export type Opcion = {
  id: string;
  name: string;
  category: string;
  price_cop: number;
  deposit_cop: number | null;
  is_active: boolean;
};
export type Asignacion = {
  member_id: string;
  service_id: string;
  price_override_cop: number | null;
  commission_bps: number | null;
};
export const porcentaje = z
  .string()
  .trim()
  .regex(/^\d{1,3}([.,]\d{1,2})?$/)
  .transform((v) => {
    const [n, d = ""] = v.split(/[.,]/);
    return Number(n) * 100 + Number(d.padEnd(2, "0"));
  })
  .pipe(z.int().max(10000));
const opcional = z.literal("").transform(() => null);
const tarifa = z
  .string()
  .regex(/^\d{1,8}$/)
  .transform(Number)
  .pipe(z.int().min(1).max(10000000));
const base = z.strictObject({ id: z.uuid(), revision: z.int().positive() });
export const operacion = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("revocar"), id: z.uuid() }),
  base.extend({ tipo: z.literal("estado"), active: z.boolean() }),
  base.extend({
    tipo: z.literal("guardar"),
    nombre: persona,
    base: porcentaje,
    servicios: z.array(
      z.strictObject({
        id: idServicio,
        price: tarifa.or(opcional),
        commission: porcentaje.or(opcional),
      }),
    ),
  }),
]);
export type Cambio = z.input<typeof operacion>;
