/** Une demande mal formée (400). */
export class CommsInputError extends Error {}
/** Un canal, un message ou un compte que l'on ne voit pas (404). */
export class CommsNotFoundError extends Error {}
/** Un geste qui revient à un autre (403). */
export class CommsForbiddenError extends Error {}
/** Un geste que l'état du canal n'admet plus (409). */
export class CommsStateError extends Error {}
