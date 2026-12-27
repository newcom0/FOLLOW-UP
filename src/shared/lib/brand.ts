// The platform's name. The client has not named the platform yet: this is a placeholder, kept in one place so the real
// name changes everywhere at once. Its mark is NodesMark in shared/ui.
export const BRAND = {
  ar: "منصة المشاريع",
  en: "Projects Platform",
};

/** The icons' files (app/layout.tsx, app/manifest.ts). Raised when they change: browsers keep the old one under its old address. */
export const ICONS = 2;
export const iconFile = (file: string) => `/${file}?v=${ICONS}`;
