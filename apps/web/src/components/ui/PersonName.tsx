import { nomAvecGrade } from "@/lib/data/users";

/** Le grade et l'arme devant le nom (réponse 12), sur une ligne : quand la place manque, le grade se coupe et le nom reste. */
export function PersonName({ nom, grade, className = "" }: { nom: string; grade?: string | null; className?: string }) {
  const full = nomAvecGrade({ nom, grade });
  const avant = full === nom ? "" : full.slice(0, full.length - nom.length).trimEnd();
  return (
    <span dir="auto" title={full} className={`flex min-w-0 ${className}`}>
      {avant && <span className="min-w-0 shrink truncate">{avant}</span>}
      <span className={avant ? "ms-1 max-w-full shrink-0 truncate" : "min-w-0 truncate"}>{nom}</span>
    </span>
  );
}
