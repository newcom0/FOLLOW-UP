import { Bug, FolderKanban, LayoutGrid, Megaphone, MessagesSquare, SquareCheckBig, User, UsersRound, type LucideProps } from "lucide-react";
import type { RowKind } from "../types";

const ICON = { page: LayoutGrid, project: FolderKanban, task: SquareCheckBig, bug: Bug, announcement: Megaphone, person: User, team: UsersRound, chat: MessagesSquare };

/** The sign of a kind of thing: a project, a team, a chat… */
export function KindIcon({ kind, ...props }: { kind: RowKind } & LucideProps) {
  const Icon = ICON[kind];
  return <Icon aria-hidden="true" {...props} />;
}
