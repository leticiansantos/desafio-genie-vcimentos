/** Same shape as T, with string values: English and Spanish must translate every Portuguese key (checked by TypeScript). */
export type Forma<T> = { [K in keyof T]: T[K] extends string ? string : Forma<T[K]> };

/**
 * One area of the app with its texts in the three languages, side by side, so a translator sees the three versions
 * together. Keys are used as t('<area>.<key>'), for example t('inicio.ola', { nome }). Placeholders: {{name}}.
 */
export function secao<T extends object>(s: { pt: T; en: Forma<T>; es: Forma<T> }) {
  return s;
}
