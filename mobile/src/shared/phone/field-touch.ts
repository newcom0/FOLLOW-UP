// A swipe that starts on a text field moves the page (modules/field-touch).
import { requireOptionalNativeModule } from "expo";

const phone = requireOptionalNativeModule<{ letPageScroll(tag: number): Promise<void> }>("FieldTouch");

export function letPageScroll(field: unknown) {
  const tag = (field as { __nativeTag?: number } | null)?.__nativeTag;
  if (phone && tag) void phone.letPageScroll(tag).catch(() => {});
}
