import { Folder, FolderPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Button, ChoiceWindow, Dialog, errorText, Field, Input, usePaged, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { FOLDER_NAME, folderOf, nameTaken, NO_FOLDER, putInFolder, removeFolder, saveFolder, useFolders, type ProjectFolder } from "../folders";
import { seenProject } from "../seen";
import { fits } from "../shows";
import type { Project } from "../types";

type Named = Pick<Project, "id" | "name" | "name_en">;

/** Said wherever a folder is made: nobody else has it (folders.ts). */
export function useFolderNote() {
  const { tr } = useFmt();
  return tr("المجلدات ترتيب خاص بك: تظهر لك وحدك، في هذا المتصفح.", "Folders are your own way to sort: only you see them, in this browser.");
}

/** What is wrong with a folder's name, or nothing. */
export function useFolderNameCheck() {
  const { tr } = useFmt();
  const folders = useFolders();
  return (name: string, but?: number) => (!name.trim() ? tr("اكتب اسم المجلد.", "Enter the folder's name.") : nameTaken(folders, name, but) ? tr("لديك مجلد بهذا الاسم.", "You have a folder with this name.") : "");
}

/** Makes a folder, or changes one: its name and which projects are in it. */
export function FolderWindow({ folder, onClose, onMade, onRemoved }: { /** Left out: a new one. */ folder?: ProjectFolder; onClose: () => void; onMade?: (id: number) => void; onRemoved?: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const note = useFolderNote();
  const check = useFolderNameCheck();
  const folders = useFolders();
  const load = useLoad(() => projectsApi.projects());
  const [name, setName] = useState(folder?.name ?? "");
  const [inside, setInside] = useState<readonly number[]>(folder?.projects ?? []);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const line = useRef<HTMLInputElement>(null);
  useEffect(() => line.current?.select(), []);

  // The completed ones have their own place; one that is in the folder stays in it, uncounted.
  const list = (load.data ?? []).filter((p) => fits(p, ""));
  const { items, pager, top } = usePaged(list, { size: 6, param: null, label: tr("صفحات المشاريع", "Project pages") });
  const chosen = list.filter((p) => inside.includes(p.id)).length;

  const save = () => {
    const wrong = check(name, folder?.id);
    if (wrong) {
      setError(wrong);
      return line.current?.focus();
    }
    const id = saveFolder({ id: folder?.id, name, projects: inside });
    toast(folder ? tr("حُفظ المجلد.", "The folder is saved.") : tr(`أُنشئ مجلد «${name.trim()}».`, `The folder “${name.trim()}” is made.`));
    onClose();
    if (!folder) onMade?.(id);
  };
  const remove = () => {
    removeFolder(folder!.id);
    toast(tr("حُذف المجلد. مشاريعه باقية.", "The folder is deleted. Its projects are still here."));
    onClose();
    onRemoved?.();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={folder ? tr("عدّل المجلد", "Edit the folder") : tr("مجلد جديد", "New folder")}
      className="max-w-lg"
      footer={
        <>
          {folder &&
            (asking ? (
              <Button onClick={remove} className="me-auto bg-danger text-white hover:bg-danger/90">
                {tr("نعم، احذف المجلد فقط", "Yes, delete only the folder")}
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => setAsking(true)} className="me-auto text-danger">
                {tr("احذف المجلد", "Delete the folder")}
              </Button>
            ))}
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save}>{folder ? tr("احفظ", "Save") : tr("أنشئ المجلد", "Create the folder")}</Button>
        </>
      }
    >
      <form
        noValidate
        className="win-stack"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label={tr("اسم المجلد", "Folder name")} htmlFor="folder-name" error={error}>
          <Input ref={line} id="folder-name" dir="auto" maxLength={FOLDER_NAME} value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />
        </Field>
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">{chosen ? tr(`المشاريع التي فيه: ${arN(chosen, W.project)}`, `In it: ${enN(chosen, W.project)}`) : tr("اختر المشاريع التي فيه", "Choose the projects in it")}</legend>
          {load.state.status === "error" ? (
            <p role="alert" className="text-sm text-danger">
              {errorText(load.state.error, tr)}
            </p>
          ) : !load.data ? (
            <p className="py-4 text-sm text-muted">{tr("يُحمَّل…", "Loading…")}</p>
          ) : !list.length ? (
            <p className="text-sm text-muted">{tr("لا مشاريع بعد.", "No projects yet.")}</p>
          ) : (
            <ul ref={top as React.Ref<HTMLUListElement>} className="pm-picks">
              {items.map((p) => {
                const other = folderOf(folders, p.id);
                const on = inside.includes(p.id);
                return (
                  <li key={p.id}>
                    <label>
                      <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={on} onChange={() => setInside(on ? inside.filter((id) => id !== p.id) : [...inside, p.id])} />
                      <span className="min-w-0 flex-1 text-sm font-medium">
                        <bdi>{lang === "en" && p.name_en ? p.name_en : p.name}</bdi>
                      </span>
                      {other && other.id !== folder?.id && <span className="text-xs text-muted">{on ? tr(`سيخرج من «${other.name}»`, `Leaves “${other.name}”`) : tr(`في «${other.name}»`, `In “${other.name}”`)}</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {pager}
        </fieldset>
        <p className="text-[13px] text-muted">{note}</p>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

/** Puts one project in a folder, in another one, in a new one, or out of them all. */
export function ProjectFolderWindow({ project, onClose }: { project: Named; onClose: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const folders = useFolders();
  const check = useFolderNameCheck();
  const note = useFolderNote();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  // As the folder itself counts them: the ones this person sees that are not completed.
  const count = (f: ProjectFolder) => f.projects.filter((id) => (seenProject(id)?.state ?? "done") !== "done").length;
  const into = (folder: string) => toast(tr(`صار المشروع في مجلد «${folder}».`, `The project is in the folder “${folder}” now.`));

  const make = () => {
    const wrong = check(name);
    if (wrong) return setError(wrong);
    saveFolder({ name, projects: [project.id] });
    into(name.trim());
    onClose();
  };

  return (
    <ChoiceWindow
      title={tr("مجلد المشروع", "The project's folder")}
      about={lang === "en" && project.name_en ? project.name_en : project.name}
      label={tr("مجلداتك", "Your folders")}
      list={[
        ...folders.map((f) => ({ id: f.id, name: f.name, sign: <Folder size={18} aria-hidden="true" />, note: count(f) ? tr(arN(count(f), W.project), enN(count(f), W.project)) : tr("فارغ", "Empty") })),
        { id: NO_FOLDER, name: tr("بلا مجلد", "No folder"), sign: <i aria-hidden="true" className="tw-dot is-none" /> },
      ]}
      now={folderOf(folders, project.id)?.id ?? NO_FOLDER}
      onChoose={(id) => {
        putInFolder(project.id, id);
        const to = folders.find((f) => f.id === id);
        if (to) into(to.name);
        else toast(tr("خرج المشروع من مجلده.", "The project is out of its folder."));
      }}
      onClose={onClose}
    >
      <form
        noValidate
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          make();
        }}
      >
        <div className="min-w-0 flex-1">
          <Field label={tr("أو في مجلد جديد", "Or in a new folder")} htmlFor="new-folder-name" error={error}>
            <Input id="new-folder-name" dir="auto" maxLength={FOLDER_NAME} placeholder={tr("اسم المجلد", "Folder name")} value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>
        <Button type="submit" variant="secondary" className={error ? "mb-7" : undefined}>
          <FolderPlus size={16} aria-hidden="true" />
          {tr("أنشئه", "Create it")}
        </Button>
      </form>
      <p className="text-[13px] text-muted">{note}</p>
    </ChoiceWindow>
  );
}
