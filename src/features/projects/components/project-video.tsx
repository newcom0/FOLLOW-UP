import { Film, Play, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { cn } from "@/shared/lib/utils";
import { Button, Dialog, errorText, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { canSetProjectVideo, VIDEO_LIMITS, videoProblem } from "../rules";
import type { Project, ProjectVideo } from "../types";

/** A file's length in seconds, read by the browser from the file itself (its first bytes), before anything is sent. */
function lengthOf(file: File) {
  return new Promise<number>((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    const done = (n: number) => {
      URL.revokeObjectURL(url);
      resolve(n);
    };
    v.onloadedmetadata = () => {
      if (Number.isFinite(v.duration)) return done(v.duration);
      // Some recordings (Chrome's own, some screen recorders) don't write their length: jumping far past the end makes
      // the browser read the whole file and find it.
      v.ontimeupdate = () => {
        v.ontimeupdate = null;
        done(Number.isFinite(v.duration) ? v.duration : 0);
      };
      v.currentTime = 1e9;
    };
    v.onerror = () => done(0);
    v.src = url;
  });
}

/**
 * The project's short video as a small planet beside the project in its sky (Yasser, 21 December 2026: "a place for
 * short videos in the project… a small planet… upload videos up to 60 seconds, showing a small video for the project we
 * work on; one video for a project"). Pressing it opens a window that plays it; who manages the project adds, replaces
 * or removes it there. The length and the type are checked in the browser first, and again by the server.
 */
export function ProjectVideoMoon({ project, className, plain }: { project: Project; className?: string; /** An ordinary button instead of the planet. */ plain?: boolean }) {
  const { tr, num } = useFmt();
  const me = useUser();
  const toast = useToast();
  const [video, setVideo] = useState<ProjectVideo | null>(project.video ?? null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const may = canSetProjectVideo(me, project);
  // Nothing to show and nothing to add: no planet.
  if (!video && !may) return null;

  const secs = (n: number) => tr(`${num(Math.round(n))} ث`, `${Math.round(n)} s`);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    const duration = await lengthOf(file);
    // "video/webm;codecs=vp9" is still a WebM video.
    const p = videoProblem({ type: file.type.split(";")[0], size: file.size, duration });
    if (p) {
      setProblem(
        p === "long"
          ? tr(`الفيديو ${secs(duration)}، والحد دقيقة واحدة. قصّه ثم ارفعه.`, `The video is ${secs(duration)}; the limit is one minute. Trim it, then upload it.`)
          : p === "big"
            ? tr("الملف أكبر من 150 ميغابايت.", "The file is bigger than 150 MB.")
            : p === "empty"
              ? tr("تعذّرت قراءة هذا الفيديو. جرّب ملفاً آخر.", "This video can't be read. Try another file.")
              : tr("اختر فيديو MP4 أو WebM أو MOV.", "Choose an MP4, WebM or MOV video."),
      );
      return;
    }
    setBusy(0);
    try {
      setVideo(await projectsApi.setVideo(project.id, file, duration, (r) => setBusy(r)));
      toast(tr("حُفظ فيديو المشروع.", "The project's video is saved."), "success");
    } catch (e) {
      setProblem(errorText(e, tr));
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    setBusy(0);
    try {
      await projectsApi.removeVideo(project.id);
      setVideo(null);
      toast(tr("أُزيل فيديو المشروع.", "The project's video is removed."), "info");
    } catch (e) {
      setProblem(errorText(e, tr));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {plain ? (
        <Button variant="secondary" pill className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">
          {video ? <Play size={15} aria-hidden="true" /> : <Film size={15} aria-hidden="true" />}
          {video ? tr("شاهد فيديو المشروع", "Watch the project's video") : tr("أضف فيديو", "Add a video")}
        </Button>
      ) : (
        <button type="button" className={cn("pv-moon", !video && "is-empty", className)} onClick={() => setOpen(true)} aria-haspopup="dialog">
          <span className="pv-ball" aria-hidden="true">
            {video ? <Play size={16} fill="currentColor" /> : <Film size={16} />}
          </span>
          <span className="pv-name">{video ? tr("فيديو المشروع", "Project video") : tr("أضف فيديو", "Add a video")}</span>
          {video && <span className="pv-meta num">{secs(video.duration)}</span>}
        </button>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} title={tr("فيديو المشروع", "Project video")} className="max-w-2xl">
        <div className="flex flex-col gap-4 p-5">
          {video ? (
            // The project's own video: no captions exist for it.
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video key={video.url} src={video.url} controls playsInline preload="metadata" className="pv-player" />
          ) : (
            <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              {tr("لا فيديو بعد. أضف فيديو قصيراً (حتى دقيقة) يعرض المشروع.", "No video yet. Add a short one (up to a minute) that shows the project.")}
            </p>
          )}
          {problem && (
            <p role="alert" className="text-sm font-medium text-danger">
              {problem}
            </p>
          )}
          {busy !== null && (
            <p className="text-sm text-muted" aria-live="polite">
              {tr("جارٍ الرفع…", "Uploading…")} <span className="num">{Math.round(busy * 100)}%</span>
            </p>
          )}
          {may && (
            <div className="flex flex-wrap items-center gap-2">
              <input ref={input} type="file" accept={VIDEO_LIMITS.types.join(",")} className="sr-only" tabIndex={-1} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
              <Button onClick={() => input.current?.click()} disabled={busy !== null}>
                <Upload size={15} aria-hidden="true" />
                {video ? tr("استبدل الفيديو", "Replace the video") : tr("ارفع فيديو", "Upload a video")}
              </Button>
              {video && (
                <Button variant="ghost" onClick={remove} disabled={busy !== null}>
                  <Trash2 size={15} aria-hidden="true" />
                  {tr("أزل الفيديو", "Remove the video")}
                </Button>
              )}
              <span className="text-xs text-muted">{tr("فيديو واحد للمشروع، حتى 60 ثانية · MP4 أو WebM أو MOV", "One video per project, up to 60 seconds · MP4, WebM or MOV")}</span>
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
}
