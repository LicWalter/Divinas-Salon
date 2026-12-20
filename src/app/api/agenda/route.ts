import { sql } from "drizzle-orm";
import { acceso, membresia } from "@/server/auth/sesion";
import { escucharAgenda, withTenant, local } from "@/server/db";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (!local()) return new Response(null, { status: 403 });
  const actor = await acceso();
  const snapshot = () =>
    withTenant(actor.user, actor.business_id, async (tx) => {
      const rows =
        actor.role === "stylist"
          ? await tx.execute(sql`select * from salon.my_schedule()`)
          : await tx.execute(
              sql`select a.id,a.starts_at,a.status,a.attendance_reply,s.id as sale from salon.appointments a left join salon.sales s on s.business_id=a.business_id and s.appointment_id=a.id order by a.id`,
            );
      const cierres =
        actor.role === "stylist"
          ? []
          : await tx.execute(
              sql`select cash_date from salon.cash_closures order by cash_date`,
            );
      return JSON.stringify([rows, cierres]);
    });
  let stop = () => {};
  const stream = new ReadableStream({
    async start(controller) {
      const encode = new TextEncoder();
      let closed = false,
        prev = await snapshot();
      const emit = (text: string) => {
        if (!closed) controller.enqueue(encode.encode(text));
      };
      const check = async () => {
        try {
          const current = await membresia(actor.user);
          if (
            current?.member_id !== actor.member_id ||
            current.role !== actor.role
          ) {
            emit("data: login\n\n");
            stop();
            return;
          }
          const next = await snapshot();
          if (prev !== next) {
            prev = next;
            emit("data: actualizar\n\n");
          }
        } catch {
          stop();
        }
      };
      const sub = await escucharAgenda(() => void check());
      const heart = setInterval(() => emit(": ok\n\n"), 15000);
      const timer = setTimeout(() => stop(), 120000);
      stop = () => {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        clearInterval(heart);
        void sub.unlisten();
        try {
          controller.close();
        } catch {}
      };
      if (req.signal.aborted) {
        stop();
        return;
      }
      req.signal.addEventListener("abort", stop, { once: true });
      emit("retry: 1500\n\n");
      await check();
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private,no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
