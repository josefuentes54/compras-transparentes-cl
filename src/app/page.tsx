import { Suspense } from "react";
import { Explorador } from "@/features/explorador/Explorador";

export default function Page() {
  return (
    <Suspense>
      <Explorador />
    </Suspense>
  );
}
