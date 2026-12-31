"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useOpens } from "@/lib/useNavContext";

type Props = Omit<ComponentProps<typeof Link>, "href"> & {
  href: string;
  /** Écran fermé à ce compte : le nom reste, en texte, avec ces classes. Sans elles, rien ne s'affiche. */
  text?: string;
};

/**
 * Un lien vers un écran de la plateforme. Il suit la règle du menu : un compte
 * à qui l'écran n'est pas ouvert ne reçoit pas un lien qui le refuserait.
 */
export function ScreenLink({ href, text, className, children, ...rest }: Props) {
  const opens = useOpens();
  if (opens(href)) {
    return (
      <Link href={href} className={className} {...rest}>
        {children}
      </Link>
    );
  }
  if (text === undefined) return null;
  return (
    <span dir={rest.dir} title={rest.title} className={text}>
      {children}
    </span>
  );
}
