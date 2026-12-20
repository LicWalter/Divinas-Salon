import { Ingreso, type Params } from "@/features/acceso/Ingreso";
export default function Registro({ searchParams }: { searchParams: Params }) {
  return <Ingreso registro params={searchParams} />;
}
