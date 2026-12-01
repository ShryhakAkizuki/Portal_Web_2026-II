/**
 * Texturas procedurales del juego, organizadas por entidad. El ruido fBm y las
 * utilidades de canvas compartidas viven en `noise.ts`. Sin archivos ni
 * licencias; en entornos sin DOM cada generador devuelve null.
 */
export { hashString } from './noise';
export { makePanelTexture } from './wall';
export { makeCeilingTexture } from './ceiling';
export { makeCrateTexture } from './crate';
export { makeDoorTexture } from './door';
export { makeWaterTexture } from './water';
