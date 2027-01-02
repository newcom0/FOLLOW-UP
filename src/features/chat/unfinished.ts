// A message with files is written in two steps: the message itself, then each of its files (docs/backend.md section 11).
// When a file doesn't get through, the message is there already. This remembers it, so that sending again puts what is
// missing on the same message and doesn't write a second one; and when the person gives the file up, a message with
// nothing in it is taken away again. No React here: the writing box (components/composer.tsx) has one for its files, one
// for a recording and one for a GIF.
import type { Attachment } from "@/features/attachments";
import type { ChatKey, Message, MessageInput } from "./types";

/** The server's calls it needs (api.ts). */
export interface Steps {
  send(key: ChatKey, input: MessageInput): Promise<Message>;
  editMessage(id: number, body: string): Promise<Message>;
  deleteMessage(id: number): Promise<Message>;
}

export function unfinished(api: Steps) {
  let message: Message | null = null;
  let files: Attachment[] = [];
  const whole = () => message && { ...message, files };
  const forget = () => {
    message = null;
    files = [];
  };
  return {
    /** The message that waits for its files, with those that arrived; null when nothing waits. */
    get now() {
      return whole();
    },
    /** Writes the message, or goes on with the one that is there: its words are brought up to what the box says now. */
    async begin(key: ChatKey, input: MessageInput) {
      if (!message) message = await api.send(key, input);
      else if (input.body && input.body !== message.body) message = await api.editMessage(message.id, input.body);
      return message.id;
    },
    /** One file, by the call that puts it on the message. */
    async add(put: (messageId: number) => Promise<Attachment>) {
      if (message) files = [...files, await put(message.id)];
    },
    /** Everything is there: the whole message, and nothing waits any more. */
    end() {
      const done = whole();
      forget();
      return done;
    },
    /**
     * The person doesn't want to send what is missing. Words or files that did arrive stay, as the message they are; a
     * message with nothing in it goes. Gives back what is left of it (null: nothing).
     */
    async giveUp() {
      const left = whole();
      forget();
      if (!left || left.body || left.files.length) return left;
      // Without a connection it can't be taken away now: the chat then says that its file never came (rules.ts).
      await api.deleteMessage(left.id).catch(() => {});
      return null;
    },
  };
}
export type Unfinished = ReturnType<typeof unfinished>;
