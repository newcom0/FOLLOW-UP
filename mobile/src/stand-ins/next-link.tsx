// `next/link` for the phone: an `<a>`, whose press is a step in the app (src/html/hosts.tsx, giveLinks).
import type { ComponentProps, MouseEvent } from "react";

interface Props extends ComponentProps<"a"> {
  href: string;
  prefetch?: boolean | null;
  replace?: boolean;
  scroll?: boolean;
  /** Told when the press really goes to the page. */
  onNavigate?: (e: { preventDefault(): void }) => void;
}
export default function Link({ prefetch: _, replace: __, scroll: ___, onNavigate, onClick, ...rest }: Props) {
  const press = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (!e.defaultPrevented) onNavigate?.(e);
  };
  return <a {...rest} onClick={onNavigate ? press : onClick} />;
}
