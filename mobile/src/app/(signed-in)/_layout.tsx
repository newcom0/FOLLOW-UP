// The signed-in screens: the pages of the bar ((tabs)), and the screens opened from them (a project, a task, the
// account…) on top. The root layout lets in only a signed-in person, so every screen here may use useUser().
// SiteRules keeps the CEO's switches and custom roles up to date, so the bar and the pages follow them.
// BellCount keeps the number on the bell (unread notifications and chats) up to date.
import { Stack } from "expo-router";
import { SiteRules } from "~/features/account";
import { BellCount } from "~/features/notifications";
import { useTheme } from "~/shared/lib/theme";

export default function SignedInLayout() {
  const { c } = useTheme();
  return (
    <>
      <SiteRules />
      <BellCount />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: "slide_from_right" }} />
    </>
  );
}
