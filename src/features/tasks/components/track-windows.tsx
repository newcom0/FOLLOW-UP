import { useEffect, useRef, useState } from "react";
import { authApi } from "@/features/auth";
import { projectsApi } from "@/features/projects";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Avatar, Button, ChoiceWindow, Dialog, errorText, Field, Input, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import { epicColor, NO_EPIC, tasksOf } from "../epics";
import { LIMITS } from "../rules";
import type { Epic, Task } from "../types";

// The small windows of the right-click menu (track-menu.tsx). In the two lists one press is enough: it saves and closes.

/** A track's name, and nothing else. */
export function TrackNameWindow({ track, onClose }: { track: Epic; onClose: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [title, setTitle] = useState(track.title);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Ready to be written over at once.
  const line = useRef<HTMLInputElement>(null);
  useEffect(() => line.current?.select(), []);

  const save = async () => {
    const next = title.trim();
    if (!next) return setError(tr("اكتب اسم المحور.", "Enter the track's name."));
    if (next === track.title) return onClose();
    setBusy(true);
    setError("");
    try {
      await tasksApi.updateEpic(track.id, { title: next });
      toast(tr("تغيّر اسم المحور.", "The track's name changed."));
      onClose();
    } catch (e) {
      setError((e instanceof ApiError && e.errors?.title) || errorText(e, tr));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={tr("اسم المحور", "The track's name")}
      className="max-w-md"
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ", "Save")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label={tr("الاسم", "Name")} htmlFor="track-name" error={error}>
          <Input ref={line} id="track-name" dir="auto" value={title} maxLength={LIMITS.epicTitle} invalid={!!error} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

/** Puts a task in a track of its project, moves it to another, or takes it out of every track. */
export function TaskTrackWindow({ task, now, onClose }: { task: Task; now: number; onClose: () => void }) {
  const { tr, num } = useFmt();
  const toast = useToast();
  const { state, reload } = useLoad(() => Promise.all([tasksApi.epics(task.project_id), tasksApi.tasks(task.project_id)]), [task.project_id]);
  const [tracks, tasks] = state.status === "ready" ? state.data : [undefined, []];
  const count = (id: number) => num(tasksOf(id, tasks, tracks ?? []).length);
  const list = tracks && [
    ...tracks.map((e) => ({ id: e.id, name: e.title, sign: <i aria-hidden="true" className="tw-dot" style={{ background: epicColor(e.tone) }} />, note: count(e.id) })),
    { id: NO_EPIC, name: tr("بلا محور", "No track"), sign: <i aria-hidden="true" className="tw-dot is-none" />, note: count(NO_EPIC) },
  ];
  return (
    <ChoiceWindow
      title={tr("محور المهمة", "The task's track")}
      about={task.title}
      label={tr("محاور المشروع", "The project's tracks")}
      list={list}
      // Its track was removed meanwhile: it is in none.
      now={tracks && !tracks.some((e) => e.id === now) ? NO_EPIC : now}
      failed={state.status === "error" ? state.error : null}
      retry={reload}
      empty={tracks && !tracks.length ? tr("لا محاور في هذا المشروع بعد. أضف محوراً أولاً من صفحة المشروع.", "This project has no tracks yet. Add one first, on the project's page.") : undefined}
      onChoose={async (id) => {
        await tasksApi.updateTask(task.id, { epic_id: id === NO_EPIC ? null : id });
        const name = tracks?.find((e) => e.id === id)?.title;
        toast(name ? tr(`نُقلت المهمة إلى محور «${name}».`, `The task moved to the “${name}” track.`) : tr("أُخرجت المهمة من محورها.", "The task was taken out of its track."));
      }}
      onClose={onClose}
    />
  );
}

/** Who answers for a track: one of the project's people, or nobody. */
export function TrackLeadWindow({ track, onClose }: { track: Epic; onClose: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const { state, reload } = useLoad(() => Promise.all([projectsApi.project(track.project_id), authApi.users()]), [track.project_id]);
  const nobody = track.owner_id ?? 0;
  const list =
    state.status === "ready"
      ? [
          // The same people as in the track's form (epic-form.tsx): not a deleted account, unless the track is still theirs.
          ...state.data[1]
            .filter((u) => u.id === track.owner_id || (!u.deleted_at && (u.id === state.data[0].pm_id || state.data[0].member_ids.includes(u.id))))
            .map((u) => ({ id: u.id, name: lang === "en" && u.name_en ? u.name_en : u.name, sign: <Avatar user={u} size="sm" /> })),
          { id: 0, name: tr("بلا مسؤول", "No lead"), sign: <i aria-hidden="true" className="tw-dot is-none is-person" /> },
        ]
      : undefined;
  return (
    <ChoiceWindow
      title={tr("مسؤول المحور", "The track's lead")}
      about={track.title}
      label={tr("أعضاء المشروع", "The project's people")}
      list={list}
      now={nobody}
      failed={state.status === "error" ? state.error : null}
      retry={reload}
      onChoose={async (id) => {
        await tasksApi.updateEpic(track.id, { owner_id: id || null });
        toast(id ? tr("تغيّر مسؤول المحور.", "The track's lead changed.") : tr("صار المحور بلا مسؤول.", "The track has no lead now."));
      }}
      onClose={onClose}
    />
  );
}
