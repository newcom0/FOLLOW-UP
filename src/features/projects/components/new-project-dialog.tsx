import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { canMarkTrial } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, errorText, Field, Input, Select, useShowFirstError, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { NO_FOLDER, putInFolder, saveFolder, useFolders } from "../folders";
import { FOLDER_NAME } from "../kept-limits";
import { canChangePm, mayLeadNewProject } from "../rules";
import { useFolderNameCheck, useFolderNote } from "./folder-windows";
import { MemberPicker } from "./member-picker";
import { ProjectFields } from "./project-fields";
import { endOf, valuesOf, type ProjectValues } from "./project-values";
import type { Project } from "../types";

/** In the folder's list: make a new one. */
const NEW = "new";

/**
 * Create a project: its main fields, this person's folder for it (an old one or a new one) and its members. It starts with the seven base statuses and no phases (the
 * project's settings page adds those). After saving, the new project's board opens.
 */
export function NewProjectDialog({
  open,
  onClose,
  user,
  people,
  folder,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  user: User;
  people: User[];
  /** The folder it is made from: chosen already. */
  folder?: number;
  /** Opens it another way than going to its page (the Nodes map). */
  onCreated?: (project: Project) => void;
}) {
  const { tr } = useFmt();
  const toast = useToast();
  const router = useRouter();
  // A department manager creates projects they manage; the CEO picks the manager.
  // A department manager runs what they create; anyone else who may create one (the CEO, the monitoring officer) picks
  // the department manager.
  const pickPm = canChangePm(user) || user.role !== "pm";
  const fresh = () => valuesOf(undefined, pickPm ? undefined : user.id);
  const [v, setV] = useState<ProjectValues>(fresh);
  const [members, setMembers] = useState<number[]>([]);
  const folders = useFolders();
  const folderNote = useFolderNote();
  const checkFolder = useFolderNameCheck();
  const [into, setInto] = useState(String(folder ?? NO_FOLDER));
  const [folderName, setFolderName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  useShowFirstError(errors);
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ProjectValues>(k: K, value: ProjectValues[K]) => setV((old) => ({ ...old, [k]: value }));

  // Each time the window opens, it starts empty, not with what was typed last time.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setV(fresh());
      setMembers([]);
      setInto(String(folder ?? NO_FOLDER));
      setFolderName("");
      setErrors({});
      setFormError(undefined);
    }
  }

  const save = async () => {
    // The checks a person can fix at once, before asking the server (the server checks everything again).
    const missing: Record<string, string> = {};
    if (!v.name.trim()) missing.name = tr("اكتب اسم المشروع.", "Enter the project's name.");
    if (!v.pm_id) missing.pm_id = tr("اختر مسؤول المشروع: مدير قسم أو قائد فريق.", "Choose the project lead: a department manager or a team leader.");
    if (!v.start) missing.start = tr("اختر تاريخ البدء.", "Choose the start date.");
    if (v.has_end && !v.end) missing.end = tr("اختر التاريخ المتوقع للإنجاز، أو أزل العلامة.", "Choose the expected end date, or untick it.");
    const wrong = into === NEW && checkFolder(folderName);
    if (wrong) missing.folder = wrong;
    if (Object.keys(missing).length) return setErrors(missing);

    setBusy(true);
    setErrors({});
    setFormError(undefined);
    try {
      const project = await projectsApi.createProject({
        name: v.name,
        name_en: v.name_en,
        description: v.description,
        pm_id: Number(v.pm_id),
        member_ids: members,
        start: v.start,
        end: endOf(v) || undefined,
        priority: v.priority,
        ...(canMarkTrial(user) ? { trial: v.trial } : {}),
      });
      // The project is made: a folder that is refused is only said, not a reason to ask for the project again.
      const filed = into === NEW ? saveFolder({ name: folderName, projects: [project.id] }) : Number(into) ? putInFolder(project.id, Number(into)) : undefined;
      await filed?.catch(() => toast(tr("أُنشئ المشروع، لكنه لم يوضع في المجلد.", "The project is created, but it was not put in the folder."), "danger"));
      toast(tr(`أُنشئ المشروع ${project.code}.`, `Project ${project.code} created.`));
      onClose();
      if (onCreated) onCreated(project);
      else router.push(`/projects/${project.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("مشروع جديد", "New project")}
      className="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? tr("جارٍ الإنشاء…", "Creating…") : tr("أنشئ المشروع", "Create project")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <ProjectFields
          v={v}
          set={set}
          errors={errors}
          managers={people.filter((u) => mayLeadNewProject(u, user))}
          canPickPm={pickPm}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={tr("المجلد (اختياري)", "Folder (optional)")} htmlFor="project-folder" hint={folderNote}>
            <Select id="project-folder" value={into} onChange={(e) => setInto(e.target.value)}>
              <option value={NO_FOLDER}>{tr("بلا مجلد", "No folder")}</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
              <option value={NEW}>{tr("مجلد جديد…", "New folder…")}</option>
            </Select>
          </Field>
          {into === NEW && (
            <Field label={tr("اسم المجلد الجديد", "The new folder's name")} htmlFor="project-new-folder" error={errors.folder}>
              <Input id="project-new-folder" dir="auto" maxLength={FOLDER_NAME} value={folderName} invalid={!!errors.folder} onChange={(e) => setFolderName(e.target.value)} />
            </Field>
          )}
        </div>
        <MemberPicker people={people} value={members} onChange={setMembers} locked={v.pm_id ? [Number(v.pm_id)] : []} error={errors.member_ids} />
        <p className="text-[13px] text-muted">
          {tr(
            "يبدأ المشروع بالحالات الأساسية السبع. تضاف الحالات الخاصة والمراحل من إعدادات المشروع.",
            "The project starts with the seven base statuses. Add its own statuses and phases in the project's settings.",
          )}
        </p>
        {formError && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
