// The CEO's advanced settings (/advanced): every company rule in one place, like Project 2's "Setup". A tree of parts
// on the side with a quick find (it finds a part by the names of the settings inside it too), the chosen part on the
// other side (?s=work in the address), and ONE draft for all parts with a bar at the bottom to save or undo it.
// On a phone the tree is a short list to choose from, so the part itself is on the first screen.
import { AlertTriangle, ChevronDown, Save, Search, ScrollText, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createPortal } from "react-dom";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { cn, matches } from "@/shared/lib/utils";
import { Button, Empty, ErrorBox, LoadingBlock, Select, Skeleton } from "@/shared/ui";
import { HomePart } from "../components/part-home";
import { PART_KEYS, partHref, type PartKey } from "../components/part-links";
import { PART_NAMES } from "../components/part-names";
import { SettingsPanel, useSettingsDraft } from "../components/settings-draft";
import { canUseAdvancedSettings, PART_WORDS } from "../rules";

interface Leaf {
  key: PartKey | "admin" | "audit";
  ar: string;
  en: string;
  icon: LucideIcon;
  /** Another page of the platform, instead of a part of this one. */
  href?: string;
}

const leaf = (key: PartKey): Leaf => ({ key, ...PART_NAMES[key] });

const TREE: { ar: string; en: string; leaves: Leaf[] }[] = [
  { ar: "", en: "", leaves: [leaf("home")] },
  {
    ar: "قواعد العمل",
    en: "Business rules",
    leaves: [leaf("work"), leaf("tasks")],
  },
  {
    ar: "الصلاحيات والإشعارات",
    en: "Rights and notifications",
    leaves: [leaf("permissions"), leaf("roles"), leaf("notify")],
  },
  {
    ar: "أدوات المدير التنفيذي",
    en: "The CEO's tools",
    leaves: [leaf("features"), leaf("security"), leaf("names"), leaf("announce"), leaf("history")],
  },
  {
    ar: "المنصة",
    en: "Platform",
    leaves: [
      { key: "admin", ar: "الحسابات والفرق", en: "Accounts and teams", icon: Users, href: "/admin" },
      { key: "audit", ar: "سجل العمليات", en: "Audit log", icon: ScrollText, href: "/audit" },
    ],
  },
];

export function AdvancedPage() {
  const { tr } = useFmt();
  usePageTitle(tr("الإعدادات المتقدمة", "Advanced settings"));
  const me = useUser();
  if (!canUseAdvancedSettings(me)) return <Empty title={tr("الإعدادات المتقدمة للمدير التنفيذي وحده", "The advanced settings are for the CEO only")} />;
  // The part comes from the address (?s=), which Next.js reads inside <Suspense>.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Setup />
    </Suspense>
  );
}

function PageSkeleton() {
  return (
    <LoadingBlock className="page-col grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
      <Skeleton className="h-12 lg:h-[34rem]" />
      <Skeleton className="h-[34rem]" />
    </LoadingBlock>
  );
}

function Setup() {
  const { tr } = useFmt();
  const router = useRouter();
  const asked = useSearchParams().get("s") ?? "home";
  const part: PartKey = (PART_KEYS as string[]).includes(asked) ? (asked as PartKey) : "home";
  const draft = useSettingsDraft();
  const [q, setQ] = useState("");

  if (!draft.ready) {
    const { load } = draft;
    return (
      <div className="page-col flex flex-col gap-5">
        <Title />
        {load.state.status === "error" ? <ErrorBox error={load.state.error} onRetry={load.reload} /> : <PageSkeleton />}
      </div>
    );
  }

  const { saved, pending, pendingParts, errorParts, busy, save } = draft;
  const dirty = pending > 0;
  const body = part === "home" ? <HomePart saved={saved} /> : <SettingsPanel part={part} draft={draft} />;

  const match = (l: Leaf) => !q.trim() || matches(q, l.ar, l.en, PART_WORDS[l.key]);
  const leafName = (l: Leaf) => tr(l.ar, l.en);

  return (
    <div className="page-col flex flex-col gap-5 pb-28">
      <Title />
      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Phone and tablet: a short list to choose the part from, so the part is on the first screen. */}
        <div className="flex flex-col gap-2 lg:hidden">
          <label htmlFor="adv-part" className="text-sm font-medium">
            {tr("القسم", "Section")}
          </label>
          <Select id="adv-part" value={part} onChange={(e) => router.push(partHref(e.target.value as PartKey))}>
            {TREE.map((g, i) => {
              const leaves = g.leaves.filter((l) => !l.href);
              if (!leaves.length) return null;
              const options = leaves.map((l) => (
                <option key={l.key} value={l.key}>
                  {leafName(l)}
                  {pendingParts.has(l.key as PartKey) ? ` (${tr("غير محفوظ", "unsaved")})` : ""}
                </option>
              ));
              return g.ar ? (
                <optgroup key={i} label={tr(g.ar, g.en)}>
                  {options}
                </optgroup>
              ) : (
                options
              );
            })}
          </Select>
          <div className="flex flex-wrap gap-2">
            {TREE.flatMap((g) => g.leaves)
              .filter((l) => l.href)
              .map((l) => (
                <Link key={l.key} href={l.href!} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-[13px] text-muted hover:border-accent hover:text-accent">
                  <l.icon size={14} aria-hidden="true" />
                  {leafName(l)}
                </Link>
              ))}
          </div>
        </div>

        {/* Computer: the tree, in a card that stays in view. */}
        <aside className="hidden h-fit rounded-2xl border border-line bg-card p-3 shadow-card lg:sticky lg:top-24 lg:block">
          <label className="mb-3 flex h-10 items-center gap-2 rounded-xl border border-line bg-card-2 px-3 focus-within:border-accent">
            <Search size={15} aria-hidden="true" className="text-faint" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("بحث سريع", "Quick find")} aria-label={tr("بحث سريع في الإعدادات", "Quick find in the settings")} className="w-full bg-transparent text-sm outline-none placeholder:text-faint" />
          </label>
          <nav aria-label={tr("أقسام الإعدادات المتقدمة", "Advanced settings sections")} className="flex flex-col gap-3">
            {TREE.map((g, i) => {
              const leaves = g.leaves.filter(match);
              if (!leaves.length) return null;
              return (
                <div key={i}>
                  {g.ar && (
                    <p className="flex items-center gap-1 px-2 pb-1 text-[11px] font-semibold tracking-wide text-faint">
                      <ChevronDown size={12} aria-hidden="true" />
                      {tr(g.ar, g.en)}
                    </p>
                  )}
                  <ul>
                    {leaves.map((l) => {
                      const active = !l.href && l.key === part;
                      return (
                        <li key={l.key}>
                          <Link
                            href={l.href ?? partHref(l.key as PartKey)}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors",
                              active ? "bg-accent-soft font-semibold text-accent-ink" : "text-muted hover:bg-card-2 hover:text-text",
                            )}
                          >
                            <l.icon size={16} aria-hidden="true" className="shrink-0" />
                            <span className="min-w-0 flex-1 truncate">{leafName(l)}</span>
                            {pendingParts.has(l.key as PartKey) && (
                              <span className="size-2 shrink-0 rounded-full bg-accent" title={tr("تغييرات غير محفوظة", "Unsaved changes")}>
                                <span className="sr-only">{tr("(غير محفوظ)", "(unsaved)")}</span>
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {!TREE.some((g) => g.leaves.some(match)) && <p className="px-2 py-3 text-center text-[13px] text-muted">{tr("لا قسم بهذا الاسم", "No section by that name")}</p>}
          </nav>
        </aside>

        <div className="min-w-0">{body}</div>
      </div>

      {/* The bar goes straight into <body>: the frame's settle-in effect would otherwise hold it inside the page. */}
      {dirty && typeof document !== "undefined" && createPortal(
        <div role="region" aria-label={tr("حفظ التغييرات", "Save the changes")} className="save-bar">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2">
            <div className="me-auto flex min-w-0 items-center gap-2 text-sm font-semibold">
              {errorParts.length ? <AlertTriangle size={17} aria-hidden="true" className="shrink-0 text-danger" /> : <Save size={17} aria-hidden="true" className="shrink-0 text-accent" />}
              {errorParts.length ? (
                <span>
                  {tr("صحّح الحقول المعلَّمة بالأحمر قبل الحفظ", "Fix the fields marked in red before saving")}
                  <span className="font-normal text-muted">
                    {" "}
                    {tr("في: ", "in: ")}
                    {errorParts.map((p, i) => (
                      <span key={p}>
                        {i > 0 && tr("، ", ", ")}
                        <Link href={partHref(p)} className="text-danger underline underline-offset-2">
                          {tr(PART_NAMES[p].ar, PART_NAMES[p].en)}
                        </Link>
                      </span>
                    ))}
                  </span>
                </span>
              ) : (
                <span>
                  {tr("لديك تغييرات غير محفوظة", "You have unsaved changes")} <span className="num font-normal text-muted">({pending})</span>
                </span>
              )}
            </div>
            <Button
              variant="secondary"
              onClick={draft.undo}
            >
              {tr("تراجع", "Undo")}
            </Button>
            <Button onClick={save} disabled={busy || errorParts.length > 0}>
              <Save size={16} aria-hidden="true" />
              {tr("حفظ", "Save")}
            </Button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function Title() {
  const { tr } = useFmt();
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold">{tr("الإعدادات المتقدمة", "Advanced settings")}</h1>
      <p className="text-sm text-muted">{tr("قواعد العمل والصلاحيات والإشعارات والميزات، بيدك دون الحاجة إلى مبرمج", "Business rules, rights, notifications and features, in your hands, no developer needed")}</p>
    </header>
  );
}
