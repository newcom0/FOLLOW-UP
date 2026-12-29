import { CirclePlay } from "lucide-react";
import { useEffect } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { addMenuItems } from "@/shared/lib/menu-items";
import { useUser } from "@/shared/lib/session";
import { useToast } from "@/shared/ui";
import { makeActive, notActiveText } from "../make-active";
import { canMakeActive } from "../rules";
import { seenProject } from "../seen";

/** The right-click menu's "Make it active", on a project that the server still keeps as "planned". Mounted once, with the menu. */
export function ActiveMenu() {
  const { tr, lang } = useFmt();
  const me = useUser();
  const toast = useToast();

  useEffect(
    () =>
      addMenuItems(({ project: id }) => {
        const project = id ? seenProject(id) : undefined;
        if (!project || !canMakeActive(me, project)) return [];
        const name = lang === "en" && project.name_en ? project.name_en : project.name;
        const run = () =>
          void makeActive(project.id).then(
            () => toast(tr(`صار مشروع «${name}» نشطاً.`, `The project “${name}” is active now.`)),
            (e) => toast(notActiveText(e, tr), "danger"),
          );
        return [{ key: "project-active", label: tr("اجعله نشطاً", "Make it active"), icon: CirclePlay, run }];
      }),
    [me, tr, lang, toast],
  );
  return null;
}
