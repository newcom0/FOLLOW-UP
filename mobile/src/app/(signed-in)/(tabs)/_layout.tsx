// The pages of the bar (the website's menu): one tab each, kept alive while you move between them (each keeps its
// place and scroll), and drawn only the first time it is opened. The bar itself is the app's own (shared/shell), and it
// shows only the pages the person's job allows; this list is every page the bar can hold.
import { Tabs } from "expo-router/tabs";
import { useTheme } from "~/shared/lib/theme";
import { RailBar } from "~/shared/shell";

const PAGES = [
  "index",
  "dashboard",
  "my-tasks",
  "chat",
  "quick-actions",
  "announcements",
  "performance",
  "teams",
  "ratings",
  "reports",
  "monitoring",
  "inbox",
  "requests",
  "admin",
  "audit",
];

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs
      screenOptions={{ headerShown: false, lazy: true, freezeOnBlur: true, sceneStyle: { backgroundColor: c.bg } }}
      tabBar={({ state, navigateToTab, insets }) => (
        <RailBar
          current={state.routes[state.index]?.name ?? "index"}
          bottom={insets.bottom}
          onOpen={(name) => {
            const route = state.routes.find((r) => r.name === name);
            if (route) navigateToTab(route.key);
          }}
        />
      )}
    >
      {PAGES.map((name) => (
        <Tabs.Screen key={name} name={name} />
      ))}
    </Tabs>
  );
}
