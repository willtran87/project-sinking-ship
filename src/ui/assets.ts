/**
 * Full address of a room's picture. It is used through a CSS variable inside the stylesheet, where
 * a relative path would be resolved against the stylesheet's own folder, so it has to be absolute.
 */
export const roomArt = (id: string): string => new URL(`assets/rooms/${id}.jpg`, document.baseURI).href;
