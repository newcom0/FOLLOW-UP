import { Folder } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt, type Tr } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Button, Dialog, errorText, Field, Input, usePaged, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { foldersOf, nameTaken, removeFolder, saveFolder, setFolders, useFolders, type ProjectFolder } from "../folders";
import { FOLDER_NAME } from "../kept-limits";
import { seenProject } from "../seen";
import { fits } from "../shows";
import type { Project } from "../types";

type Named = Pick<Project, "id" | "name" | "name_en">;

/** Said wherever a folder is made: nobody else has it (folders.ts). */
export function useFolderNote() {
  const { tr } = useFmt();
  return tr("المجلدات ترتيب خاص بك: تظهر لك وحدك، على كل جهاز تدخل منه.", "Folders are your own way to sort: only you see them, on every device you sign in on.");
}

/** Why the server did not take it: the field's own words when it has some. */
const folderError = (e: unknown, tr: Tr) => (e instanceof ApiError && e.errors ? (Object.values(e.errors)[0] ?? errorText(e, tr)) : errorText(e, tr));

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
  const [busy, setBusy] = useState(false);
  const line = useRef<HTMLInputElement>(null);
  useEffect(() => line.current?.select(), []);

  // The completed ones have their own place; one that is in the folder stays in it, uncounted.
  const list = (load.data ?? []).filter((p) => fits(p, ""));
  const { items, pager, top } = usePaged(list, { size: 6, param: null, label: tr("صفحات المشاريع", "Project pages") });
  const chosen = list.filter((p) => inside.includes(p.id)).length;

  const save = async () => {
    const wrong = check(name, folder?.id);
    if (wrong) {
      setError(wrong);
      return line.current?.focus();
    }
    setBusy(true);
    let id: number;
    try {
      id = await saveFolder({ id: folder?.id, name, projects: inside });
    } catch (e) {
      setBusy(false);
      return setError(folderError(e, tr));
    }
    toast(folder ? tr("حُفظ المجلد.", "The folder is saved.") : tr(`أُنشئ مجلد «${name.trim()}».`, `The folder “${name.trim()}” is made.`));
    onClose();
    if (!folder) onMade?.(id);
  };
  const remove = async () => {
    setBusy(true);
    try {
      await removeFolder(folder!.id);
    } catch (e) {
      setBusy(false);
      return setError(folderError(e, tr));
    }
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
              <Button onClick={remove} disabled={busy} className="me-auto bg-danger text-white hover:bg-danger/90">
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
          <Button onClick={save} disabled={busy}>
            {folder ? tr("احفظ", "Save") : tr("أنشئ المجلد", "Create the folder")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="win-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void save();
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
                const others = foldersOf(folders, p.id).filter((f) => f.id !== folder?.id);
                const on = inside.includes(p.id);
                return (
                  <li key={p.id}>
                    <label>
                      <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={on} onChange={() => setInside(on ? inside.filter((id) => id !== p.id) : [...inside, p.id])} />
                      <span className="min-w-0 flex-1 text-sm font-medium">
                        <bdi>{lang === "en" && p.name_en ? p.name_en : p.name}</bdi>
                      </span>
                      {others.length > 0 && <span className="max-w-[45%] truncate text-xs text-muted">{others.length === 1 ? tr(`في «${others[0]!.name}»`, `In “${others[0]!.name}”`) : tr(`في ${arN(others.length, W.folder)}`, `In ${enN(others.length, W.folder)}`)}</span>}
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

/** Which folders a project is in: one, several or none, and a new one for it. */
export function ProjectFolderWindow({ project, onClose }: { project: Named; onClose: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const folders = useFolders();
  const check = useFolderNameCheck();
  const note = useFolderNote();
  const [into, setInto] = useState<readonly number[]>(() => foldersOf(folders, project.id).map((f) => f.id));
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { items, pager, top } = usePaged(folders, { size: 6, param: null, label: tr("صفحات المجلدات", "Folder pages") });
  // As the folder itself counts them: the ones this person sees that are not completed.
  const count = (f: ProjectFolder) => f.projects.filter((id) => (seenProject(id)?.state ?? "done") !== "done").length;

  const save = async () => {
    const wrong = name.trim() ? check(name) : "";
    if (wrong) return setError(wrong);
    setBusy(true);
    try {
      await setFolders(project.id, into);
      if (name.trim()) await saveFolder({ name, projects: [project.id] });
    } catch (e) {
      setBusy(false);
      return setError(folderError(e, tr));
    }
    const names = [...folders.filter((f) => into.includes(f.id)).map((f) => f.name), ...(name.trim() ? [name.trim()] : [])];
    if (!names.length) toast(tr("المشروع ليس في أي مجلد الآن.", "The project is in no folder now."));
    else if (names.length === 1) toast(tr(`صار المشروع في مجلد «${names[0]}».`, `The project is in the folder “${names[0]}” now.`));
    else toast(tr(`صار المشروع في ${arN(names.length, W.folder)}.`, `The project is in ${enN(names.length, W.folder)} now.`));
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={tr("مجلدات المشروع", "The project's folders")}
      className="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {tr("احفظ", "Save")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="win-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void save();
        }}
      >
        <p className="text-sm font-medium">
          <bdi>{lang === "en" && project.name_en ? project.name_en : project.name}</bdi>
        </p>
        {folders.length > 0 && (
          <div className="flex flex-col gap-2">
            <ul ref={top as React.Ref<HTMLUListElement>} aria-label={tr("مجلداتك", "Your folders")} className="pm-picks">
              {items.map((f) => {
                const on = into.includes(f.id);
                return (
                  <li key={f.id}>
                    <label>
                      <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={on} onChange={() => setInto(on ? into.filter((id) => id !== f.id) : [...into, f.id])} />
                      <Folder size={18} aria-hidden="true" />
                      <span className="min-w-0 flex-1 text-sm font-medium">
                        <bdi>{f.name}</bdi>
                      </span>
                      <span className="text-xs text-muted">{count(f) ? tr(arN(count(f), W.project), enN(count(f), W.project)) : tr("فارغ", "Empty")}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {pager}
          </div>
        )}
        <Field label={folders.length ? tr("وفي مجلد جديد (اختياري)", "And in a new folder (optional)") : tr("اسم المجلد الجديد", "New folder's name")} htmlFor="new-folder-name" error={error}>
          <Input id="new-folder-name" dir="auto" maxLength={FOLDER_NAME} placeholder={tr("اسم المجلد", "Folder name")} value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />
        </Field>
        <p className="text-[13px] text-muted">{note}</p>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
