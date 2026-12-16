// The signed-in screens: a stack (the projects list first, then what it opens). The root layout lets in only a
// signed-in person, so every screen here may use useUser(). The stack's page colour follows day and night.
import { Stack } from "expo-router";
import { useTheme } from "~/shared/lib/theme";

export default function SignedInLayout() {
  const { c } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />;
}
