import { useMemo } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { Empty, ErrorBox, LoadingBlock, Skeleton } from "@/shared/ui";
import { adminApi } from "../api";
import { AttentionRows } from "../components/attention-list";
import { AboutPanel, BackupPanel, DataPanel, StoragePanel } from "../components/health-panels";
import { Panel } from "../components/panel";
import { needsAttention } from "../health";
import { canAdminister } from "../rules";

/**
 * System health (/admin/health): what needs attention (each line opens the page that fixes it), the data's size, the
 * storage by kind against the quota, the last backup as the server reports it, and which version talks to which API.
 */
export function HealthPage() {
  const { tr } = useFmt();
  usePageTitle(tr("صحة النظام", "System health"));
  const me = useUser();
  const allowed = canAdminister(me);
  const load = useLoad(() => (allowed ? Promise.all([adminApi.health(), adminApi.users(), adminApi.teams()]) : Promise.resolve(null)), [allowed]);
  const items = useMemo(() => (load.data ? needsAttention({ health: load.data[0], users: load.data[1], teams: load.data[2], now: new Date() }) : []), [load.data]);

  if (!allowed) return <Empty title={tr("هذه الصفحة لمسؤول النظام والمدير التنفيذي", "This page is for the system admin and the CEO")} />;
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{tr("صحة النظام", "System health")}</h1>
        <p className="text-sm text-muted">{tr("حجم البيانات والمساحة والنسخ الاحتياطي، وما يحتاج إلى انتباه.", "The data's size, storage and backups, and what needs attention.")}</p>
      </header>
      {load.state.status === "loading" ? (
        <LoadingBlock className="flex flex-col gap-5">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </LoadingBlock>
      ) : load.state.status === "error" ? (
        <ErrorBox error={load.state.error} onRetry={load.reload} />
      ) : load.data ? (
        <>
          <Panel id="attention" title={items.length ? tr(`يحتاج إلى انتباه (${items.length})`, `Needs attention (${items.length})`) : tr("يحتاج إلى انتباه", "Needs attention")}>
            <AttentionRows items={items} />
          </Panel>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
            <StoragePanel health={load.data[0]} />
            <div className="flex flex-col gap-5">
              <BackupPanel health={load.data[0]} />
              <AboutPanel health={load.data[0]} />
            </div>
          </div>
          <DataPanel health={load.data[0]} />
        </>
      ) : null}
    </div>
  );
}
