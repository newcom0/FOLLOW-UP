import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useRouteParam } from "@/shared/lib/route-param";
import { Empty, PageHead } from "@/shared/ui";
import { MemberProfile } from "../components/member-profile";

/** Someone's profile as a page of its own: a link to it, a new tab, a reload (/people/5). */
export function MemberPage() {
  const { tr } = useFmt();
  const id = Number(useRouteParam("people"));
  const title = tr("ملف العضو", "Member profile");
  usePageTitle(title);
  return (
    <div className="page-col max-w-2xl">
      <PageHead title={title} />
      {id ? <MemberProfile key={id} id={id} page /> : <Empty title={tr("لم نجد هذا الشخص.", "This person was not found.")} />}
    </div>
  );
}
