# @argos/api-client — le contrat de l'API et ses types

- `openapi.json` — le contrat versionné, exporté depuis `apps/api`.
- `src/openapi.d.ts` — ses types, générés par `openapi-typescript`.

Le client que les écrans emploient est dans `apps/web/src/lib/api-client/` : il
lit une copie de ces types, parce que Turbopack ne résout pas de façon fiable un
paquet `.ts` hors de la racine de `apps/web`.

## Après un changement d'API

```bash
npm run contract:sync    # à la racine : exporte, régénère, recopie les types
npm run contract:check   # ce que la CI vérifie
```
