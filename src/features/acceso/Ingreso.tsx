import Link from "next/link";
import { autenticar, google, ingresarDemo } from "./actions";
import { googleActivo, localAuth } from "@/server/auth/config";
import { Clave, Enviar } from "./Campos";
const errores: Record<string, string> = {
  datos:
    "Revisa el correo y usa una contraseña de al menos 10 caracteres y hasta 72 bytes.",
  cuenta:
    "Revisa el correo y la contraseña. Si acabas de registrarte, confirma tu correo si recibiste un enlace.",
  conexion:
    "No pudimos conectar con el servicio de acceso. Inténtalo de nuevo.",
  limite:
    "Demasiados intentos. Espera unos minutos antes de volver a intentarlo.",
  enlace: "El enlace venció o ya fue utilizado. Inicia sesión de nuevo.",
  google: "No pudimos iniciar sesión con Google.",
};
export type Params = Promise<Record<string, string | undefined>>;
export async function Ingreso({
  registro = false,
  params,
}: {
  registro?: boolean;
  params: Params;
}) {
  const { error, confirmar, salida } = await params;
  return (
    <>
      <h1>{registro ? "Crea tu cuenta" : "Inicia sesión"}</h1>
      <p>
        {registro
          ? "Registra tu salón o únete a un equipo con un código."
          : "Entra a tu salón para consultar la agenda y gestionar tu jornada."}
      </p>
      {error && (
        <p role="alert">
          {registro && error === "cuenta"
            ? "No pudimos crear la cuenta. Revisa tus datos o intenta iniciar sesión."
            : Object.hasOwn(errores, error)
              ? errores[error]
              : "Revisa los datos."}
        </p>
      )}
      {(confirmar || salida) && (
        <p role="status">
          {confirmar
            ? "Revisa tu correo para confirmar la cuenta."
            : "Cerraste sesión correctamente."}
        </p>
      )}
      <form action={autenticar}>
        <input
          type="hidden"
          name="mode"
          value={registro ? "signup" : "signin"}
        />
        <label>
          Correo electrónico
          <input
            type="email"
            name="email"
            placeholder="nombre@ejemplo.com"
            autoComplete="email"
            required
            maxLength={254}
          />
        </label>
        <Clave registro={registro} />
        <Enviar text={registro ? "Crear cuenta" : "Entrar"} />
      </form>
      {googleActivo() && (
        <form action={google}>
          <button className="outline">Continuar con Google</button>
        </form>
      )}
      <p>
        {registro ? "¿Ya tienes cuenta? " : "¿Primera vez en SalonYa? "}
        <Link href={registro ? "/login" : "/registro"}>
          {registro ? "Inicia sesión" : "Crea tu cuenta"}
        </Link>
      </p>
      <Link href="/precios">Planes y precios</Link>
      {localAuth() && (
        <>
          <form action={ingresarDemo}>
            <button className="outline">Explorar demo de Divinas</button>
          </form>
          <small>
            Entorno local · Usa un correo ficticio y una contraseña de prueba.
            No se enviarán correos.
          </small>
        </>
      )}
    </>
  );
}
