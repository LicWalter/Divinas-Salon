import { Ingreso, type Params } from "@/features/acceso/Ingreso";
export default function Login({ searchParams }: { searchParams: Params }) {
  return <Ingreso params={searchParams} />;
}
