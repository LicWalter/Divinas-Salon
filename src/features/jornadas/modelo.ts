import { z } from "zod";
export const dias = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
export const orden = [1, 2, 3, 4, 5, 6, 0];
export const motivos = {
  vacation: "Vacaciones",
  absence: "Ausencia",
  lunch: "Almuerzo",
  break: "Descanso",
};
const reloj = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const intervalo = z.strictObject({ opens: reloj, closes: reloj });
const pausa = intervalo.extend({ kind: z.enum(["lunch", "break"]) });
const turno = intervalo.extend({ breaks: z.array(pausa) });
export type Turno = z.infer<typeof turno>;
export type Horario = Turno & { weekday: number; member_id: string };
export type Ausencia = {
  id: string;
  member_id: string;
  kind: keyof typeof motivos;
  allDay: boolean;
  start: string;
  end: string;
};
export function problema(turnos: Turno[]) {
  let fin = "";
  for (const t of [...turnos].sort((a, b) => a.opens.localeCompare(b.opens))) {
    if (t.opens >= t.closes)
      return "La salida debe ser posterior a la entrada, en el mismo día.";
    if (t.opens < fin) return "Los turnos no pueden superponerse.";
    fin = t.closes;
    let anterior = t.opens;
    for (const p of [...t.breaks].sort((a, b) =>
      a.opens.localeCompare(b.opens),
    )) {
      if (p.opens >= p.closes || p.opens < t.opens || p.closes > t.closes)
        return "Cada pausa debe empezar y terminar dentro de su turno.";
      if (p.opens < anterior) return "Hay pausas que se superponen.";
      anterior = p.closes;
    }
  }
  return null;
}
const base = z.strictObject({ member: z.uuid(), revision: z.int().positive() });
const fechaHora = z.iso
  .datetime({ local: true })
  .refine((s) => s.length === 16);
const permiso = z
  .strictObject({
    id: z.uuid().optional(),
    kind: z.enum(["vacation", "absence", "break", "lunch"]),
    allDay: z.boolean(),
    start: z.string(),
    end: z.string(),
  })
  .refine((v) => {
    const formato = v.allDay ? z.iso.date() : fechaHora;
    return (
      formato.safeParse(v.start).success &&
      formato.safeParse(v.end).success &&
      (v.allDay ? v.start <= v.end : v.start < v.end) &&
      (v.kind === "absence" || v.allDay === (v.kind === "vacation"))
    );
  });
export const cambio = z.discriminatedUnion("tipo", [
  base.extend({
    tipo: z.literal("semana"),
    days: z.array(z.int().min(0).max(6)).min(1).max(7),
    shifts: z.array(turno).refine((s) => !problema(s)),
  }),
  base.extend({ tipo: z.literal("ausencia"), data: permiso }),
  base.extend({ tipo: z.literal("quitar"), id: z.uuid() }),
]);
export type Cambio = z.input<typeof cambio>;
