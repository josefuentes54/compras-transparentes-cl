import { Suspense } from "react";
import { Pagina } from "@/features/explorador/Pagina";

export default function Page() {
  return (
    <Suspense>
      <Pagina />
    </Suspense>
  );
}
