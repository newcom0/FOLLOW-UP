import { Plus } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, usePaged, WindowFoot } from "@/shared/ui";
import type { Review } from "../types";
import { ReviewCard } from "./review-card";

/** A person's periodic reviews in a window of the Nodes map, newest first, with the way to write one (for who may). */
export function ReviewsPanel({ reviews, people, me, onWrite }: { reviews: Review[]; people: Map<number, User>; me: Pick<User, "id">; /** Opens the form: a new one, or a draft to go on with. Left out for who may not write one. */ onWrite?: (draft?: Review) => void }) {
  const { tr } = useFmt();
  const { items, pager, top } = usePaged(reviews, { label: tr("صفحات التقييم الدوري", "Review pages"), param: null, size: 6 });
  return (
    <section ref={top} aria-label={tr("التقييم الدوري", "Periodic reviews")} className="flex flex-col gap-4">
      <p className="text-[13px] leading-relaxed text-muted">
        {tr("يكتبه المسؤول المباشر عن فترة كاملة: أرقام المهام مع تقديره لجودة العمل والتعاون.", "The direct manager writes it about a whole period: the task numbers with their view of quality and teamwork.")}
      </p>
      {onWrite && (
        <WindowFoot>
          <Button pill onClick={() => onWrite()}>
            <Plus size={16} aria-hidden="true" />
            {tr("تقييم دوري جديد", "New periodic review")}
          </Button>
        </WindowFoot>
      )}
      {items.length === 0 ? <p className="text-sm">{tr("لا تقييمات دورية بعد.", "No periodic reviews yet.")}</p> : items.map((r) => <ReviewCard inWindow key={r.id} review={r} reviewer={people.get(r.reviewer_id)} mine={r.reviewer_id === me.id} onContinue={() => onWrite?.(r)} />)}
      {pager}
    </section>
  );
}
