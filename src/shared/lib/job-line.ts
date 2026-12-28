/** "المديرة التنفيذية" and "المدير التنفيذي" are the same words: without "the", and without the ending for a woman. */
const bare = (text: string) =>
  text
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/^ال/, "").replace(/ة$/, ""))
    .join(" ")
    .toLowerCase();

/** What stands under a person's name: their job as it was written for them, and their role on the site when it says more. */
export function jobLine(title: string | undefined, role: string): string[] {
  const job = title?.trim();
  if (!job) return [role];
  return bare(job) === bare(role) ? [job] : [job, role];
}
