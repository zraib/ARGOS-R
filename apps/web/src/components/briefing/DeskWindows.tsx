"use client";

import { BriefingPaper } from "@/components/briefing/BriefingPaper";
import { BriefingShow } from "@/components/briefing/BriefingShow";
import { GiveBriefing } from "@/components/briefing/GiveBriefing";
import { SignBriefing } from "@/components/briefing/SignBriefing";
import type { BriefingDesk } from "@/components/briefing/useBriefingDesk";
import { WithdrawBriefing } from "@/components/briefing/WithdrawBriefing";

/** Ce qu'un geste ouvre : signer, donner, retirer, présenter, imprimer. */
export function DeskWindows({ desk }: { desk: BriefingDesk }) {
  const close = () => desk.setOpen(null);
  const w = desk.open;
  switch (w?.kind) {
    case "sign":
      return <SignBriefing desk={desk} onClose={close} />;
    case "give":
      return <GiveBriefing desk={desk} briefing={w.briefing} onClose={close} />;
    case "withdraw":
      return <WithdrawBriefing desk={desk} briefing={w.briefing} onClose={close} />;
    case "show":
      return <BriefingShow desk={desk} onClose={close} />;
    case "print":
      return <BriefingPaper desk={desk} onDone={close} />;
    default:
      return null;
  }
}
