import { useRouteParam } from "@/shared/lib/route-param";
import { useUser } from "@/shared/lib/session";
import { PersonView } from "../components/person-view";

/** /performance/5: one person's performance, for those who may see it (the server answers 404 otherwise). */
export function PersonPage() {
  const me = useUser();
  const id = Number(useRouteParam("performance"));
  return (
    <div className="page-col">
      <PersonView key={id} userId={id} me={me} />
    </div>
  );
}
