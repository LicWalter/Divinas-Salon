"use client";
import { useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { normalizar } from "./reglas";
import { invitar } from "./actions";
export function Clave({ registro }: { registro: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <label htmlFor="password">
      Contraseña
      <span className="passwordInput">
        <input
          id="password"
          type={visible ? "text" : "password"}
          name="password"
          autoComplete={registro ? "new-password" : "current-password"}
          placeholder={registro ? "Mínimo 10 caracteres" : "Tu contraseña"}
          required
          minLength={10}
          maxLength={72}
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </span>
    </label>
  );
}
export function Enviar({ text }: { text: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="primary" disabled={pending}>
      {pending ? "Procesando…" : text}
      <ArrowRight size={17} />
    </button>
  );
}
export function DatosSalon() {
  const [slug, setSlug] = useState(""),
    [edited, setEdited] = useState(false);
  return (
    <>
      <label>
        Nombre del salón
        <input
          name="title"
          placeholder="Ej. Casa Magnolia"
          minLength={2}
          required
          maxLength={80}
          onChange={(e) => {
            if (!edited) setSlug(normalizar(e.target.value).slice(0, 48));
          }}
        />
      </label>
      <label>
        Identificador del salón
        <input
          name="slug"
          required
          minLength={3}
          maxLength={48}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          title="Letras minúsculas, números y guiones"
          placeholder="casa-magnolia"
          value={slug}
          onChange={(e) => {
            setEdited(true);
            setSlug(e.target.value.toLowerCase());
          }}
        />
      </label>
      <small>
        Reservaremos /{slug || "tu-salon"} para tu página. Podrás publicarla más
        adelante.
      </small>
    </>
  );
}
export function Invitar({
  lleno,
  pendientes,
}: {
  lleno: boolean;
  pendientes: string[];
}) {
  const [result, submit, pending] = useActionState(invitar, {
    id: "",
    code: "",
  });
  const code = result && pendientes.includes(result.id) ? result.code : "";
  return (
    <article>
      <div className="max-w-full">
        <h4>Invitar al equipo</h4>
        <p>
          El código permite un solo ingreso y vence en 24 horas. Compártelo
          únicamente con la persona invitada.
        </p>
        <form action={submit}>
          <label>
            Rol de la invitación
            <select name="role" defaultValue="stylist">
              <option value="stylist">Profesional</option>
              <option value="manager">Recepción</option>
            </select>
          </label>
          <button disabled={pending || lleno} className="primary">
            Generar código
          </button>
        </form>
        {lleno && (
          <p>
            Sin cupos disponibles. Desactiva una cuenta para invitar a otra
            persona.
          </p>
        )}
        {result === null ? (
          <p role="alert">
            No se pudo generar el código. Revisa los cupos del plan.
          </p>
        ) : (
          code && (
            <div role="status">
              <p>
                La persona debe crear una cuenta y elegir «Tengo un código de
                equipo».
              </p>
              <code className="block select-all break-all bg-rose-50 p-3">
                {code}
              </code>
            </div>
          )
        )}
      </div>
    </article>
  );
}
