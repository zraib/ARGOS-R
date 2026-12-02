// Point d'entrée du module animé. Il est chargé à la demande (`import()` dans
// `LiveEmblem`) : three.js n'entre que dans ce morceau-là du paquet, jamais
// dans celui d'un écran qui n'affiche pas d'emblème vivant.

export { mountEmblem, type EmblemMount } from "./stage";
