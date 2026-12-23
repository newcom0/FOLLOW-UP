"use client";

import { Save, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DraftBar, duplicateRole, newRole, PART_NAMES, partHref, PlainParts, RemoveRoleDialog, RoleEditor, SettingsPanel, useRolesDraft, useSettingsDraft, type PartKey, type RolesDraft } from "@/features/advanced";
import type { Fmt } from "@/shared/lib/format";
import { useFmt } from "@/shared/lib/i18n";
import { MapWindow, type MapLevel, type MapNode } from "@/shared/ui";
import { roleNode, settingsNodes, settingsPart, unnamed } from "../manage";
import { useLevels, useMap } from "../map-context";

const ADVANCED = "/advanced";
const ROLES = "/permissions";
/** Tables of ticks, a column for each job: they need the wide window. */
const WIDE: PartKey[] = ["permissions", "notify"];

/** What was changed waits on the map too, once its window is closed: a node to save it all, and one to undo it. */
function waitingNodes(n: number, bad: boolean, act: { save: () => void; undo: () => void }, f: Fmt): MapNode[] {
  if (!n) return [];
  return [
    { key: "save", label: bad ? f.tr("صحّح ثم احفظ", "Fix, then save") : f.tr("احفظ التغييرات", "Save the changes"), note: f.tr(`لم تُحفظ: ${n}`, `${n} not saved`), weight: 0.8, face: <Save />, keep: true, alert: bad, press: act.save },
    { key: "undo", label: f.tr("تراجع عنها", "Undo them"), weight: 0.35, face: <Undo2 />, keep: true, press: act.undo },
  ];
}

/** The newest of something that changes with every drawing, for the presses of nodes that must not. */
function useNewest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

/**
 * The CEO's advanced settings: each part a node that says how it stands, its settings in a window. One draft for all the
 * parts, as on the page: it is saved from any window or from its own node, and waits when another node is opened.
 */
export function AdvancedPart({ node }: { node: MapNode }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const draft = useSettingsDraft({ keep: true });
  const part = settingsPart(here.query.get("s"));

  const r = draft.ready ? draft.r : null;
  const count = draft.ready ? draft.pending : 0;
  // As text: the lists are new ones with every drawing.
  const pending = draft.ready ? [...draft.pendingParts].join() : "";
  const bad = draft.ready ? draft.errorParts.join() : "";
  const newest = useNewest(draft);
  const nodes = useMemo(() => {
    if (!r) return null;
    const parts = (s: string) => s.split(",").filter(Boolean) as PartKey[];
    return settingsNodes(r, { pending: parts(pending), bad: parts(bad) }, f);
  }, [r, pending, bad, f]);
  const { status } = draft.load.state;
  const { reload } = draft.load;
  const levels = useMemo<MapLevel[]>(() => {
    const act = {
      save: () => {
        const d = newest.current;
        if (!d.ready) return;
        // Not with a mistake in it: to the part that has one.
        if (d.errorParts.length) go(partHref(d.errorParts[0]));
        else void d.save();
      },
      undo: () => {
        if (newest.current.ready) newest.current.undo();
      },
    };
    const first: MapLevel = { node: { ...node, href: ADVANCED }, nodes: nodes ? [...nodes, ...(part ? [] : waitingNodes(count, !!bad, act, f))] : [], state: nodes ? "ready" : status, retry: reload };
    const open = part && nodes?.find((n) => n.key === `s-${part}`);
    return open ? [first, { node: open, nodes: [], state: "ready" }] : [first];
  }, [node, nodes, part, count, bad, status, reload, go, newest, f]);
  useLevels(2, levels);

  const title = part ? tr(PART_NAMES[part].ar, PART_NAMES[part].en) : "";
  const wide = !!part && WIDE.includes(part);
  const plain = useMemo(() => ({ frame: wide ? ("box" as const) : ("flat" as const), title }), [wide, title]);
  if (!part || !draft.ready) return null;
  const others = draft.errorParts.filter((k) => k !== part);
  return (
    <MapWindow key={part} title={title} size={wide ? "page" : "side"} onClose={() => go(ADVANCED)}>
      <PlainParts value={plain}>
        <SettingsPanel part={part} draft={draft} />
      </PlainParts>
      {draft.pending > 0 && (
        <DraftBar
          count={draft.pending}
          busy={draft.busy}
          onUndo={draft.undo}
          onSave={draft.save}
          errors={
            draft.errorParts.length > 0 &&
            (others.length === draft.errorParts.length ? (
              <button type="button" onClick={() => go(partHref(others[0]))} className="text-start text-danger underline underline-offset-4">
                {tr(`صحّح الخطأ في «${PART_NAMES[others[0]].ar}» أولاً`, `Fix the mistake in “${PART_NAMES[others[0]].en}” first`)}
              </button>
            ) : (
              tr("صحّح ما كُتب بالأحمر أولاً", "Fix what is in red first")
            ))
          }
        />
      )}
    </MapWindow>
  );
}

/** The roles the company made: each a node with how many people have it, all it may see and do in its window. */
export function PermissionsPart({ node }: { node: MapNode }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const draft = useRolesDraft({ keep: true });
  const key = here.query.get("role");

  const roles = draft.ready ? draft.roles : null;
  const people = draft.ready ? draft.users.data : undefined;
  const changed = draft.ready ? draft.diff.changed.join() : "";
  const bad = draft.ready ? draft.roles.filter((x) => draft.isBad(x.key)).map((x) => x.key).join() : "";
  const count = draft.ready && draft.dirty ? draft.diff.count : 0;
  const full = draft.ready && draft.full;
  const newest = useNewest(draft);
  const { status } = draft.load.state;
  const { reload } = draft.load;
  const levels = useMemo<MapLevel[]>(() => {
    const self: MapNode = { ...node, href: ROLES };
    if (!roles) return [{ node: self, nodes: [], state: status, retry: reload }];
    const nodes = roles.map((x) => roleNode(x, people?.filter((u) => u.active && u.custom_role === x.key).length, { changed: changed.split(",").includes(x.key), bad: bad.split(",").includes(x.key) }, f));
    const act = {
      save: () => {
        const d = newest.current;
        if (!d.ready) return;
        const wrong = d.roles.find((x) => d.isBad(x.key));
        if (wrong) go(roleHref(wrong.key));
        else void d.save();
      },
      undo: () => {
        if (newest.current.ready) newest.current.undo();
      },
      add: () => {
        const d = newest.current;
        if (!d.ready) return;
        const made = newRole("employee", d.data);
        d.add(made);
        go(roleHref(made.key));
      },
    };
    const first: MapLevel = {
      node: self,
      nodes: [...nodes, ...(full ? [] : [{ key: "new-role", label: tr("دور جديد", "New role"), weight: 0.45, look: "add", keep: true, press: act.add } satisfies MapNode]), ...(key ? [] : waitingNodes(count, !!bad, act, f))],
      state: "ready",
      empty: tr("لا أدوار خاصة بعد: لكلٍّ صلاحيات وظيفته. أنشئ دوراً لمن يحتاج صلاحيات مختلفة.", "No roles of your own yet: everyone has their job's rights. Make one for whoever needs different ones."),
    };
    if (!key) return [first];
    const open = nodes.find((n) => n.key === key);
    return [first, open ? { node: open, nodes: [], state: "ready" } : { node: { key, label: tr("دور", "Role"), weight: 0.5 }, nodes: [], state: "ready", empty: tr("لم نجد هذا الدور.", "This role was not found.") }];
  }, [node, roles, people, changed, bad, count, full, key, status, reload, go, newest, f, tr]);
  useLevels(2, levels);

  const role = draft.ready && draft.roles.find((x) => x.key === key);
  return role ? <RoleWindow key={role.key} role={role} draft={draft} /> : null;
}

const roleHref = (key: string) => `${ROLES}?role=${encodeURIComponent(key)}`;

function RoleWindow({ role, draft }: { role: RolesDraft["roles"][number]; draft: RolesDraft }) {
  const { go } = useMap();
  const { tr, dateTime } = useFmt();
  const [removing, setRemoving] = useState(false);
  const { data } = draft;
  const saved = draft.saved.find((x) => x.key === role.key);
  // A role just made asks for its name; it is not full of mistakes.
  const nameless = !saved && unnamed(role);
  const errors = nameless ? Object.fromEntries(Object.entries(draft.errors).filter(([k]) => k !== `roles.${role.key}.name` && k !== `roles.${role.key}.name_en`)) : draft.errors;
  return (
    <MapWindow title={tr(role.name || "دور جديد", role.name_en || role.name || "New role")} size="page" onClose={() => go(ROLES)}>
      <RoleEditor
        role={role}
        saved={saved}
        isNew={!saved}
        permissions={data.permissions}
        errors={errors}
        saving={draft.saving}
        people={draft.users.data}
        onPeopleChanged={draft.users.reload}
        onChange={draft.change}
        full={draft.full}
        onDuplicate={() => {
          const made = duplicateRole(role, draft.roles);
          draft.add(made);
          go(roleHref(made.key));
        }}
        onRemove={() => setRemoving(true)}
      />
      {data.updated_by && data.updated_at && <p className="mt-3 text-xs text-muted">{tr(`آخر حفظ للأدوار: ${data.updated_by.name}، ${dateTime(data.updated_at)}`, `Roles last saved by ${data.updated_by.name}, ${dateTime(data.updated_at)}`)}</p>}
      {draft.dirty && <DraftBar count={draft.diff.count} busy={draft.saving} onUndo={draft.undo} onSave={draft.save} errors={draft.hasErrors && (nameless ? tr("اكتب اسم الدور أولاً", "Give the role a name first") : tr("صحّح ما كُتب بالأحمر أولاً", "Fix what is in red first"))} />}
      {removing && (
        <RemoveRoleDialog
          role={role}
          people={draft.peopleOf(role.key).length}
          onClose={() => setRemoving(false)}
          onRemove={() => {
            draft.remove(role.key);
            go(ROLES);
          }}
        />
      )}
    </MapWindow>
  );
}
