// What the fields open (a list, a calendar, colours, the phone's files). The app gives them at its start
// (src/app/root.tsx), so this layer needs nothing of the app.
export interface Pickers {
  one(ask: { title: string; options: { value: string; label: string; disabled?: boolean; group?: string }[]; value: string }): Promise<string | null | undefined>;
  /** "" takes the day away; undefined: closed without a choice. */
  date(ask: { type: string; value: string; min?: string; max?: string; title: string }): Promise<string | null | undefined>;
  color(ask: { value: string }): Promise<string | null | undefined>;
  files(ask: { accept?: string; multiple: boolean; capture: boolean }): Promise<unknown[] | null>;
  dateWords(type: string, value: string, lang: string, small?: boolean): string;
  dateHint(type: string, lang: string): string;
}
const none = async () => undefined;
export const pickers: Pickers = {
  one: none,
  date: none,
  color: none,
  files: async () => null,
  dateWords: (_, value) => value,
  dateHint: (_, lang) => (lang === "ar" ? "اختر" : "Choose"),
};
export const givePickers = (p: Partial<Pickers>) => void Object.assign(pickers, p);
