"use client";

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Segmented } from "@/components/ui/Segmented";
import { canManageUsers, isSuperAdmin } from "@/lib/roles";
import type { Tab } from "@/app/administration/utilisateurs/_parts/shared";
import { UsersTab } from "@/app/administration/utilisateurs/_parts/UsersTab";
import { RolesTab } from "@/app/administration/utilisateurs/_parts/RolesTab";
import { AccessNotice } from "@/app/administration/_parts/AdminUI";

/**
 * Utilisateurs et rôles : les comptes (création, cycle de vie, codes
 * provisoires) et, pour le Super Administrateur, la matrice des modules
 * ouverts à chaque rôle.
 */
export default function UtilisateursPage() {
  const m = useModules();
  const a = m.admin;
  const role = useArgos((s) => s.role);
  const sessionUser = useArgos((s) => s.sessionUser);

  const [tab, setTab] = useState<Tab>("users");

  // Accès refusé (défense en profondeur — l'API refuse aussi sans la permission).
  if (!canManageUsers(role)) return <AccessNotice title={m.users.title} text={a.ov_access} />;

  // La matrice des rôles n'existe que pour le Super Administrateur : sans
  // elle, un sélecteur à un seul onglet n'aurait rien à sélectionner.
  const matrice = isSuperAdmin(role);
  const vue: Tab = matrice ? tab : "users";

  return (
    // Marge basse : la dernière ligne et ses actions doivent pouvoir défiler
    // au-dessus des boutons flottants.
    <section className="mx-auto flex w-full max-w-[1400px] animate-fade-in flex-col gap-4 pb-16 motion-reduce:animate-none">
      {matrice && (
        <Segmented
          label={a.us_views}
          value={vue}
          onChange={setTab}
          className="self-start"
          options={[
            { value: "users", label: m.users.tab_users },
            { value: "roles", label: m.users.tab_roles },
          ]}
        />
      )}

      {vue === "users" ? <UsersTab creatorRole={role} currentMatricule={sessionUser?.matricule ?? null} /> : <RolesTab />}
    </section>
  );
}
