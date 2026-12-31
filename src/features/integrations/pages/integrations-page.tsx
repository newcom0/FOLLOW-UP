// The AI link (/integrations, TSK-1546): a person makes a key for their AI assistant (Claude Code, Cursor, n8n…), which
// then reads and changes in their name only what the key allows. The CEO and the system admin's rights also see
// everyone's keys, and the switch of the whole link. ?tab= says which part is open.
import { Plus } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { Button, Choices, Empty, ErrorBox, LoadingBlock, PageHead, Skeleton } from "@/shared/ui";
import { aiLinkApi } from "../api";
import { AiSettings } from "../components/ai-settings";
import { KeyList } from "../components/key-list";
import { KeyWindow } from "../components/key-window";
import { NewKey } from "../components/new-key";
import { canManageAi, mayUseAi, notThereYet, stateOf } from "../rules";
import type { AiKey, AiSettings as Settings } from "../types";

type Tab = "mine" | "all" | "settings";

export function IntegrationsPage() {
  const { tr } = useFmt();
  usePageTitle(tr("ربط الذكاء الاصطناعي", "AI & Integrations"));
  // The open part comes from the address (?tab=), which Next.js reads inside <Suspense>.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Integrations />
    </Suspense>
  );
}

function PageSkeleton() {
  return (
    <LoadingBlock className="page-col flex flex-col gap-4">
      <Skeleton className="h-12 w-72" />
      <Skeleton className="h-64 rounded-2xl" />
    </LoadingBlock>
  );
}

function Integrations() {
  const { tr } = useFmt();
  const me = useUser(), manages = canManageAi(me);
  const load = useLoad(() => aiLinkApi.settings());
  const [tab, setTab] = useQueryParam<Tab>("tab", "mine", manages ? ["mine", "all", "settings"] : ["mine"]);
  const [making, setMaking] = useState(false);
  const { state, reload } = load;

  if (state.status === "loading") return <PageSkeleton />;
  const settings = state.status === "ready" ? state.data : null;
  const may = !!settings && mayUseAi(settings, me);
  return (
    <div className="page-col is-read flex flex-col gap-5">
      <PageHead
        title={tr("ربط الذكاء الاصطناعي", "AI & Integrations")}
        note={tr("أعطِ مساعدك الذكي مفتاحاً، فيقرأ المهام ويضيفها باسمك، بالصلاحيات التي تختارها فقط.", "Give your AI assistant a key: it reads and adds tasks in your name, with only the permissions you choose.")}
      >
        {may && tab === "mine" && (
          <Button onClick={() => setMaking(true)}>
            <Plus size={16} aria-hidden="true" />
            {tr("مفتاح جديد", "New key")}
          </Button>
        )}
      </PageHead>
      {state.status === "error" ? (
        notThereYet(state.error) ? (
          <Empty title={tr("الربط لم يبدأ بعد", "The link hasn't started yet")} body={tr("الصفحة جاهزة، وتعمل حين يُضاف الربط إلى الخادم.", "This page is ready, and works once the server has the link.")} />
        ) : (
          <ErrorBox error={state.error} onRetry={reload} />
        )
      ) : (
        <>
          {manages && (
            <Choices<Tab>
              label={tr("أقسام الربط", "Parts of the link")}
              items={[
                { key: "mine", label: tr("مفاتيحي", "My keys") },
                { key: "all", label: tr("مفاتيح الجميع", "Everyone's keys") },
                { key: "settings", label: tr("التشغيل", "On and off") },
              ]}
              value={tab}
              onChange={setTab}
            />
          )}
          {tab === "settings" ? (
            <AiSettings settings={state.data} onSaved={reload} />
          ) : (
            <Keys key={tab} all={tab === "all"} settings={state.data} may={may} onNew={() => setMaking(true)} />
          )}
        </>
      )}
      {making && settings && <NewKey url={settings.url} onClose={() => setMaking(false)} onMade={() => setTab("mine")} />}
    </div>
  );
}

function Keys({ all, settings, may, onNew }: { all: boolean; settings: Settings; may: boolean; onNew: () => void }) {
  const { tr } = useFmt();
  const me = useUser();
  const { state, reload } = useLoad(() => (all ? aiLinkApi.all() : aiLinkApi.mine()), [all]);
  const people = useLoad(() => (all ? authApi.users() : Promise.resolve([])), [all]);
  const byId = useMemo(() => new Map((people.data ?? []).map((u) => [u.id, u])), [people.data]);
  const [open, setOpen] = useState<AiKey | null>(null);

  if (state.status === "loading")
    return (
      <LoadingBlock>
        <Skeleton className="h-64 rounded-2xl" />
      </LoadingBlock>
    );
  if (state.status === "error") return <ErrorBox error={state.error} onRetry={reload} />;
  // The ones that work first: an ended key is only there to be understood and revoked.
  const keys = [...state.data].sort((a, b) => Number(stateOf(a) === "ended") - Number(stateOf(b) === "ended"));
  return (
    <>
      {!may && !all && (
        <p role="status" className="rounded-xl border border-line bg-card px-4 py-3 text-sm">
          {settings.enabled ? tr("الربط غير متاح لوظيفتك، فمفاتيحك لا تعمل الآن.", "The link isn't open to your job, so your keys don't work now.") : tr("الإدارة أوقفت الربط، فالمفاتيح لا تعمل الآن.", "Management has turned the link off, so keys don't work now.")}
        </p>
      )}
      {keys.length ? (
        <KeyList keys={keys} people={all ? byId : undefined} onOpen={setOpen} />
      ) : (
        <Empty
          title={all ? tr("لا مفاتيح لأحد بعد", "Nobody has a key yet") : tr("لا مفاتيح لك بعد", "You have no keys yet")}
          body={all ? undefined : tr("أنشئ مفتاحاً، ثم ضعه في Claude Code أو Cursor أو n8n.", "Make a key, then put it into Claude Code, Cursor or n8n.")}
          action={may && !all ? <Button onClick={onNew}>{tr("مفتاح جديد", "New key")}</Button> : undefined}
        />
      )}
      {open && (
        <KeyWindow
          of={open}
          url={settings.url}
          mine={open.user_id === me.id}
          owner={open.user_id === me.id ? undefined : byId.get(open.user_id)}
          onClose={() => setOpen(null)}
          onGone={() => {
            setOpen(null);
            reload();
          }}
        />
      )}
    </>
  );
}
