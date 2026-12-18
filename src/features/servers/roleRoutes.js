/** The jobs a server routes besides chat and web search (round 43 M1) — pure. Drawn by
 *  components/routing/ServerRouteBoard (round 133). */
// No machine (round 45 R1): machines are chosen per assistant, like on the phone.
// Round 133: only the jobs the HOST does — its translation, speech, recognition, embeddings and intent were
// stored but never used by it, so offering them promised what nothing did.
export const ROUTE_ROLES = ['vision', 'image'];
