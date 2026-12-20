import { sql } from "drizzle-orm";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { acceso } from "@/server/auth/sesion";
import { withTenant } from "@/server/db";
import { Notas } from "./Clientas";
async function anonimizar(form: FormData) {
  "use server";
  const { user, business_id: b } = await acceso(["owner"]);
  const id = z.uuid().safeParse(form.get("id")).data;
  if (!id || form.get("confirmar") !== "on") redirect("/agenda?tab=Clientas");
  const ok = await withTenant(
    user,
    b,
    async (tx) =>
      (await tx.execute(sql`select salon.anonymize(${b},${id}) ok`))[0].ok,
  ).catch(() => false);
  revalidatePath("/agenda");
  redirect(
    ok
      ? "/agenda?tab=Clientas&perfil=anonimo"
      : "/agenda?tab=Clientas&cliente=" + id + "&perfil=pendiente",
  );
}
async function guardar(form: FormData) {
  "use server";
  const stop = form.get("accion") === "stop";
  const { user, business_id: b } = await acceso(
    stop ? ["owner", "manager"] : ["owner"],
  );
  const id = z.uuid().parse(form.get("id"));
  const v = (name: string, max = 1000) =>
    z
      .string()
      .trim()
      .max(max)
      .parse(form.get(name) ?? "");
  const [r] = await withTenant(user, b, (tx) =>
    tx.execute(
      stop
        ? sql`select salon.stop_reminders(${b},${id}) ok`
        : sql`select salon.edit_profile(${b},${id},${v("prefs", 500)},${form.has("permiso")},${v("color")},${v("alergia")}) ok`,
    ),
  );
  revalidatePath("/agenda");
  redirect(
    "/agenda?tab=Clientas&cliente=" + id + "&perfil=" + (r.ok ? "ok" : "error"),
  );
}
export async function Perfil({
  cliente,
  resultado,
}: {
  cliente: {
    id: string;
    full_name: string;
    phone_e164: string;
    preferences: string | null;
    avisos: boolean;
  };
  resultado?: string;
}) {
  const { user, business_id, role } = await acceso(["owner", "manager"]);
  const [s] =
    role === "owner"
      ? await withTenant(user, business_id, (tx) =>
          tx.execute<{ color_notes: string; allergy_notes: string }>(
            sql`select color_notes,allergy_notes from salon.customer_profiles where customer_id=${cliente.id}`,
          ),
        )
      : [];
  return (
    <>
      <article>
        <div>
          <h4>{cliente.full_name}</h4>
          <p>
            {cliente.phone_e164} ·{" "}
            {cliente.avisos ? "Recordatorios autorizados" : "Sin recordatorios"}
          </p>
        </div>
        {cliente.avisos && (
          <form action={guardar}>
            <input type="hidden" name="id" value={cliente.id} />
            <button className="outline" name="accion" value="stop">
              Revocar recordatorios
            </button>
          </form>
        )}
        {role === "owner" ? (
          <form className="w-full" action={guardar}>
            <input type="hidden" name="id" value={cliente.id} />
            <label className="w-full">
              Preferencias generales
              <input
                name="prefs"
                maxLength={500}
                defaultValue={cliente.preferences ?? ""}
              />
            </label>
            <Notas
              key={String(!!s)}
              permitido={!!s}
              color={s?.color_notes ?? ""}
              alergia={s?.allergy_notes ?? ""}
            />
            <button className="primary">Guardar ficha</button>
          </form>
        ) : (
          <p>{cliente.preferences || "Sin preferencias registradas."}</p>
        )}
      </article>
      {role === "owner" && (
        <details>
          <summary>Privacidad de la ficha</summary>
          <p>
            Resuelve antes las citas confirmadas. Esta acción irreversible quita
            el contacto, las notas y los permisos. Conserva las visitas y las
            ventas.
          </p>
          <form action={anonimizar}>
            <input type="hidden" name="id" value={cliente.id} />
            <label>
              <input type="checkbox" required name="confirmar" /> Verifiqué la
              solicitud de la titular
            </label>
            <button className="outline">Anonimizar ficha</button>
          </form>
        </details>
      )}
      {resultado && (
        <p role="status">
          {resultado === "ok"
            ? "Ficha actualizada."
            : resultado === "pendiente"
              ? "No se pudo anonimizar. Revisa si hay citas confirmadas."
              : "No se pudo guardar."}
        </p>
      )}
    </>
  );
}
