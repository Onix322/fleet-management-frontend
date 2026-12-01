/**
 * How the image fills its box. Mirrors the CSS `object-fit` values so the
 * consumer can decide the treatment per usage: photos usually `cover`, icons
 * and diagrams `contain`.
 */
export type ImageFit = 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';
