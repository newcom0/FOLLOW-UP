/** "صباح الخير" until noon, then "مساء الخير" (and the same in English). */
export function greeting(hour: number) {
  return hour >= 5 && hour < 12 ? { ar: "صباح الخير", en: "Good morning" } : { ar: "مساء الخير", en: "Good evening" };
}

/** What a hello calls the person. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
