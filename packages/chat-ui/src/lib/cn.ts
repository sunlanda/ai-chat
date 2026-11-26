export type ClassValue = string | false | null | undefined

/** Tiny classnames helper (keeps the bundle dependency free). */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ')
}
