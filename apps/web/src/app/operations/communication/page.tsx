import { Suspense } from "react";
import { CommsConsole } from "@/components/comms/CommsConsole";

/** Le centre de communication : canaux, plan des transmissions, fil et dossier. */
export default function CommunicationPage() {
  return (
    <Suspense fallback={null}>
      <CommsConsole />
    </Suspense>
  );
}
