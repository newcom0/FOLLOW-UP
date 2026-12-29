"use client";

import { ClipboardCheck, Star } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { performanceApi, PersonSummary, ReviewDialog, ReviewsPanel, stepPeriod, type Period, type Review, type TroubledTask } from "@/features/performance";
import { MemberProfile, WriteTo } from "@/features/profile";
import { isFinished, lateDays, projectsApi } from "@/features/projects";
import { RatingDialog, ratingsApi, RatingsPanel, summarize, type RatingTarget } from "@/features/ratings";
import { tasksApi } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import { canSeeTeam } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { LoadingBlock, MapWindow, NearNode, Skeleton, tabPanel, WindowTabs, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { orNothing } from "../failed";
import { useAsked, useLevels, useMap } from "../map-context";
import { openTaskNodes, saidStars, stars } from "../people";
import { hereOf, withQuery } from "../place";
import { taskHref } from "../work";

const NONE: MapNode[] = [];

/** Someone's open tasks, in the projects they are in that this viewer sees too. */
async function openTasksOf(id: number) {
  const projects = (await projectsApi.projects()).filter((p) => p.state !== "done" && (p.pm_id === id || p.member_ids.includes(id)));
  const lists = await Promise.all(projects.map((p) => orNothing(tasksApi.tasks(p.id), [])));
  return projects.flatMap((project, i) => lists[i].filter((t) => t.assignee_id === id && !isFinished(project, t)).map((task) => ({ project, task })));
}

/**
 * One person, wherever they hang (their team, the performance): their open tasks are the nodes round them, and the window
 * beside them has their profile and how their work goes. Their ratings and their periodic reviews are nodes with a window of their own
 * (`?open=ratings`, `?open=reviews`); rating them and writing a review are forms beside their "+" nodes.
 */
export function PersonPart({
  depth,
  node,
  person,
  href,
  back,
  users,
  period,
  onPeriod,
  job,
  inTeam,
  profile,
  own = NONE,
}: {
  depth: number;
  /** Their node, as it stands among the others. */
  node: MapNode;
  person: User;
  /** Their address here. */
  href: string;
  /** Closing the window only hides it, so what hangs round them stays; with nothing round them it goes back here. */
  back?: string;
  users: User[];
  period: Period;
  onPeriod: (p: Period) => void;
  /** Their job in words, or the menu that changes it. */
  job: React.ReactNode;
  /** Opened from their team: no way to it again. */
  inTeam?: boolean;
  /** Their window opens on their profile; in the performance it opens on how their work goes. */
  profile?: boolean;
  /** More nodes round them. */
  own?: MapNode[];
}) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const me = useUser();
  const today = todayIso();
  const { id } = person;
  const work = useLoad(
    // What this viewer may not see is left out, not an error: a leader does not read their people's ratings.
    () => Promise.all([orNothing(performanceApi.person(id, period), null), orNothing(performanceApi.person(id, stepPeriod(period, -1, today)!), null), orNothing(performanceApi.criteria(), null)]),
    [id, period],
  );
  const rest = useLoad(() => Promise.all([orNothing(ratingsApi.ratings({ type: "person", id }), null), openTasksOf(id)]), [id]);
  const [shut, setShut] = useState(false);
  const [tab, setTab] = useState<"profile" | "work">(profile ? "profile" : "work");
  const [writing, setWriting] = useAsked<"rating" | "review">();
  // The unfinished review to go on with; a new one starts empty.
  const [draft, setDraft] = useState<Review>();

  const { reload: reloadWork } = work;
  const { reload: reloadRest } = rest;
  const detail = work.data?.[0] ?? null;
  const criteria = work.data?.[2] ?? null;
  const rated = rest.data?.[0] ?? null;
  const tasks = rest.data?.[1];
  const people = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const name = nameOf(person, f.lang);
  const asked = here.query.get("open");
  const open = asked === "ratings" && rated ? "ratings" : asked === "reviews" && detail ? "reviews" : null;
  const mayReview = !!detail?.can_review && !!criteria;

  const writeReview = useCallback(
    (unfinished?: Review) => {
      setDraft(unfinished);
      setWriting("review");
    },
    [setWriting],
  );

  const at = useMemo(() => {
    const self = hereOf(href);
    return { ratings: withQuery(self, { open: "ratings" }), reviews: withQuery(self, { open: "reviews" }) };
  }, [href]);

  const levels = useMemo<MapLevel[]>(() => {
    const ready = work.data && rest.data;
    const failed = work.state.status === "error" || rest.state.status === "error";
    const nodes: MapNode[] = detail && tasks ? openTaskNodes(tasks, person, f, today) : [];
    nodes.push(...own);
    const average = rated && summarize(rated.items, new Date());
    const ratings: MapNode = {
      key: "ratings",
      label: tr("التقييمات", "Ratings"),
      href: at.ratings,
      note: rated?.items.length ? tr(arN(rated.items.length, W.rating), enN(rated.items.length, W.rating)) : tr("لا تقييمات بعد", "None yet"),
      weight: 0.35,
      face: stars(average) ?? <Star />,
      keep: true,
      hint: saidStars(average, f),
    };
    const last = detail?.reviews.filter((r) => r.state === "final").sort((a, b) => b.period.to.localeCompare(a.period.to))[0];
    const reviews: MapNode = { key: "reviews", label: tr("التقييم الدوري", "Periodic reviews"), href: at.reviews, note: last ? tr("من 100", "of 100") : tr("لا تقييم بعد", "None yet"), weight: 0.35, face: last ? String(last.total) : <ClipboardCheck />, keep: true, hint: last && tr(`المجموع ${last.total}`, `Total ${last.total}`) };
    if (rated) nodes.push(ratings);
    if (detail) nodes.push(reviews);
    if (rated?.can_rate) nodes.push({ key: "rate", label: tr("قيّم", "Rate"), weight: 0.3, look: "add", keep: true, press: () => setWriting("rating") });
    if (mayReview) nodes.push({ key: "new-review", label: tr("تقييم دوري جديد", "New periodic review"), weight: 0.3, look: "add", keep: true, press: () => writeReview() });
    const first: MapLevel = {
      node: { ...node, href },
      nodes,
      state: ready ? "ready" : failed ? "error" : "loading",
      retry: () => {
        reloadWork();
        reloadRest();
      },
      empty: detail ? tr("لا مهام مفتوحة الآن.", "No open tasks now.") : undefined,
      again: () => setShut(false),
    };
    if (open) return [first, { node: open === "ratings" ? ratings : reviews, nodes: [], state: "ready" }];
    return [first];
  }, [work.data, work.state.status, reloadWork, rest.data, rest.state.status, reloadRest, detail, tasks, rated, mayReview, person, node, href, at, open, own, setWriting, writeReview, f, tr, today]);
  useLevels(depth, levels);

  const troubled = useMemo<TroubledTask[]>(() => {
    const reasons = new Map((detail?.blocked ?? []).map((b) => [b.task_id, b]));
    const late = (tasks ?? [])
      .map(({ project, task }) => ({ task, days: lateDays(project, task, today) }))
      .filter((x) => x.days > 0)
      .sort((a, b) => b.days - a.days);
    const stopped = (reason?: string) => (reason ? tr(`متوقفة: ${reason}`, `Blocked: ${reason}`) : tr("متوقفة", "Blocked"));
    return [
      ...late.map(({ task, days }) => ({
        id: task.id,
        title: task.title,
        why: reasons.has(task.id) ? `${f.due(-days)}${tr("، ", ", ")}${stopped(reasons.get(task.id)!.reason)}` : f.due(-days),
        href: taskHref(task),
      })),
      ...[...reasons.values()].filter((b) => !late.some((x) => x.task.id === b.task_id)).map((b) => ({ id: b.task_id, title: b.title, why: stopped(b.reason), href: taskHref({ id: b.task_id, project_id: b.project_id }) })),
    ];
  }, [detail, tasks, f, tr, today]);

  const target: RatingTarget = { subject: { type: "person", id }, name, memberIds: [id] };
  const close = () => setWriting(null);
  const loaded = work.data && rest.data;
  // Whoever may not follow their work has their profile here.
  const shown = loaded && !detail && !rated ? "profile" : tab;
  return (
    <>
      <NearNode node="rate">{writing === "rating" && <RatingDialog target={target} onClose={close} />}</NearNode>
      <NearNode node={open === "reviews" ? "reviews" : "new-review"}>
        {writing === "review" && detail && criteria && (
          <ReviewDialog userId={id} name={name} criteria={criteria} perf={detail.perf} period={period} draft={draft} today={today} onClose={close} onSaved={() => {}} />
        )}
      </NearNode>
      {open === "ratings" ? (
        <MapWindow title={tr(`تقييمات ${name}`, `${name}'s ratings`)} onClose={() => go(href)}>
          <RatingsPanel target={target} title={tr("التقييمات", "Ratings")} rateLabel={tr("قيّم", "Rate")} inWindow />
        </MapWindow>
      ) : open === "reviews" && detail ? (
        <MapWindow title={tr(`التقييم الدوري: ${name}`, `${name}'s periodic reviews`)} onClose={() => go(href)}>
          <ReviewsPanel reviews={detail.reviews} people={people} me={me} onWrite={mayReview ? writeReview : undefined} />
        </MapWindow>
      ) : (
        !shut &&
        !writing &&
        work.state.status !== "error" &&
        rest.state.status !== "error" && (
          <MapWindow title={id === me.id ? tr("أدائي", "My performance") : name} onClose={() => (back && !levels[0].nodes.length ? go(back) : setShut(true))}>
            {loaded && (detail || rated) && (
              <WindowTabs
                id="person"
                label={tr("أقسام الشخص", "About this person")}
                tabs={[
                  { key: "profile", label: tr("الملف", "Profile") },
                  { key: "work", label: tr("العمل", "Work") },
                ]}
                value={shown}
                onChange={setTab}
              />
            )}
            {shown === "profile" ? (
              <div {...tabPanel("person", "profile")}>
                <MemberProfile id={id} alone={false} />
              </div>
            ) : loaded ? (
              <div {...tabPanel("person", "work")}>
              <PersonSummary
                person={person}
                job={job}
                write={<WriteTo person={person} />}
                teamHref={!inTeam && person.team_id && canSeeTeam(me, { id: person.team_id }) ? `/teams/${person.team_id}` : undefined}
                detail={detail}
                before={work.data?.[1]?.perf ?? null}
                period={period}
                onPeriod={onPeriod}
                today={today}
                troubled={troubled}
                ratings={rated?.items ?? null}
                people={people}
                ratingsHref={at.ratings}
                reviewsHref={at.reviews}
                onRate={rated?.can_rate ? () => setWriting("rating") : undefined}
                onReview={mayReview ? () => writeReview() : undefined}
              />
              </div>
            ) : (
              <LoadingBlock className="flex flex-col gap-4 pt-1">
                <Skeleton className="h-14 w-3/4" />
                <Skeleton className="h-10 w-1/2" />
                <Skeleton className="h-36" />
              </LoadingBlock>
            )}
          </MapWindow>
        )
      )}
    </>
  );
}
