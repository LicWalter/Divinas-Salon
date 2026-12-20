import type { Instrumentation } from "next";
// Solo campos fijos. El mensaje, las rutas y los encabezados pueden incluir identificadores.
export const onRequestError: Instrumentation.onRequestError = (
  _error,
  _request,
  context,
) => {
  console.error(
    JSON.stringify({
      evento: "error_servidor",
      tipo: context.routeType,
      fecha: new Date().toISOString(),
    }),
  );
};
