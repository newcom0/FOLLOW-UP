// The task's comments as threads (a comment and its replies, one level, like the website), oldest first, and a box to
// write one. "Reply" under a comment answers it; the box says who you are answering and can drop it.
import { CornerDownLeft, X } from "lucide-react-native";
import { useState } from "react";
import { Keyboard, Pressable, StyleSheet, TextInput, View } from "react-native";
import { LIMITS, tasksApi, type TaskComment } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { errorText } from "~/shared/api/error-text";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { FONT, useTheme } from "~/shared/lib/theme";
import { Avatar, Button, Txt, toast } from "~/shared/ui";

interface Props {
  taskId: number;
  comments: TaskComment[];
  people: Map<number, User>;
  canWrite: boolean;
  onAdded: () => void;
  /** The box got or lost the keyboard (the page then brings it into view). */
  onWriting?: (on: boolean) => void;
}

export function Comments({ taskId, comments, people, canWrite, onAdded, onWriting }: Props) {
  const { c } = useTheme();
  const { tr } = useFmt();
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<TaskComment | null>(null);
  const [busy, setBusy] = useState(false);
  const top = comments.filter((x) => !x.parent_id);
  const repliesOf = (id: number) => comments.filter((x) => x.parent_id === id);

  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await tasksApi.addComment(taskId, text.trim(), undefined, replyTo?.id);
      setText("");
      setReplyTo(null);
      Keyboard.dismiss();
      onAdded();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      {top.length === 0 && (
        <Txt size={14} tone="faint">
          {tr("لا تعليقات بعد.", "No comments yet.")}
        </Txt>
      )}
      {top.map((cm) => (
        <View key={cm.id} style={{ gap: 10 }}>
          <Comment comment={cm} people={people} onReply={canWrite ? () => setReplyTo(cm) : undefined} />
          {repliesOf(cm.id).map((r) => (
            <View key={r.id} style={[styles.reply, { borderColor: c.line }]}>
              <Comment comment={r} people={people} small />
            </View>
          ))}
        </View>
      ))}

      {canWrite && (
        <View style={{ gap: 8 }}>
          {replyTo && (
            <View style={[styles.replying, { backgroundColor: c.chip }]}>
              <Txt size={12} tone="muted" numberOfLines={1} style={{ flex: 1 }}>
                {tr("ردّ على: ", "Replying to: ")}
                {replyTo.body}
              </Txt>
              <Pressable onPress={() => setReplyTo(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr("إلغاء الرد", "Cancel the reply")}>
                <X size={16} color={c.muted} />
              </Pressable>
            </View>
          )}
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={tr("اكتب تعليقاً…", "Write a comment…")}
            placeholderTextColor={c.faint}
            selectionColor={c.accent}
            cursorColor={c.accent}
            multiline
            maxLength={LIMITS.comment}
            accessibilityLabel={tr("تعليق جديد", "New comment")}
            onFocus={() => onWriting?.(true)}
            onBlur={() => onWriting?.(false)}
            style={[styles.input, { borderColor: c.line, backgroundColor: c.card2, color: c.text, fontFamily: FONT.regular }]}
          />
          <Button label={replyTo ? tr("أرسل الرد", "Send the reply") : tr("أضف التعليق", "Add the comment")} busy={busy} disabled={!text.trim()} onPress={send} />
        </View>
      )}
    </View>
  );
}

function Comment({ comment: cm, people, small, onReply }: { comment: TaskComment; people: Map<number, User>; small?: boolean; onReply?: () => void }) {
  const { c } = useTheme();
  const { tr, lang, ago } = useFmt();
  const author = people.get(cm.author_id);
  return (
    <View style={styles.comment}>
      {author ? <Avatar user={author} size={small ? 26 : 32} /> : <View style={{ width: small ? 26 : 32 }} />}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.meta}>
          <Txt size={13} weight="semibold">
            {author ? pickName(lang, author.name, author.name_en) : "-"}
          </Txt>
          <Txt size={12} tone="faint">
            {ago(cm.created_at)}
            {cm.edited_at ? tr(" · عُدّل", " · edited") : ""}
          </Txt>
        </View>
        {cm.deleted ? (
          <Txt size={14} tone="faint">
            {tr("حُذف هذا التعليق.", "This comment was deleted.")}
          </Txt>
        ) : (
          <Txt size={14} selectable>
            {cm.body}
          </Txt>
        )}
        {onReply && !cm.deleted && (
          <Pressable onPress={onReply} hitSlop={8} accessibilityRole="button" style={styles.replyBtn}>
            <CornerDownLeft size={13} color={c.accent} />
            <Txt size={12} tone="accent" weight="medium">
              {tr("ردّ", "Reply")}
            </Txt>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  comment: { flexDirection: "row", gap: 10 },
  meta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 8 },
  reply: { marginStart: 20, paddingStart: 12, borderStartWidth: 2 },
  replyBtn: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingVertical: 4 },
  replying: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  input: { minHeight: 84, maxHeight: 180, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15, textAlignVertical: "top" },
});
