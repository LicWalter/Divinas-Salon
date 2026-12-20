import Link from "next/link";
import { redirect } from "next/navigation";
import { identidad, membresia } from "@/server/auth/sesion";
import { registrar, salir } from "@/features/acceso/actions";
import type { Params } from "@/features/acceso/Ingreso";
import { DatosSalon, Enviar } from "@/features/acceso/Campos";
export default async function Onboarding({
  searchParams,
}: {
  searchParams: Params;
}) {
  const user = await identidad();
  if (await membresia(user)) redirect("/agenda");
  const { modo, error } = await searchParams,
    join = modo === "unirme";
  return (
    <>
      <h1>{join ? "Únete al equipo" : "Registra tu salón"}</h1>
      <p>
        {join
          ? "Pide el código de acceso a la persona propietaria del salón."
          : "Tendrás acceso de propietaria o propietario para configurar el salón y administrar el equipo."}
      </p>
      {error && (
        <p role="alert">
          {join
            ? "Revisa el nombre y el código. Puede haber vencido, estar en uso o faltar cupo en el plan. Si ya pertenecías al salón, pide que reactiven tu cuenta."
            : error === "slug"
              ? "Ese identificador ya está en uso. Prueba otro."
              : "Revisa los nombres y el identificador. Usa letras minúsculas, números y guiones. Evita nombres reservados como agenda."}
        </p>
      )}
      <form action={registrar}>
        <label>
          Tu nombre
          <input
            name="person"
            autoComplete="name"
            placeholder="Nombre y apellido"
            required
            minLength={2}
            maxLength={70}
          />
        </label>
        {join ? (
          <label>
            Código de acceso
            <input
              name="code"
              required
              minLength={32}
              maxLength={32}
              autoComplete="off"
            />
          </label>
        ) : (
          <DatosSalon />
        )}
        <Enviar text={join ? "Unirme al salón" : "Crear salón"} />
      </form>
      <Link
        className="outline"
        href={join ? "/onboarding" : "/onboarding?modo=unirme"}
      >
        {join ? "Crear mi propio salón" : "Tengo un código de equipo"}
      </Link>
      <form action={salir}>
        <button className="link">Cerrar sesión</button>
      </form>
    </>
  );
}
