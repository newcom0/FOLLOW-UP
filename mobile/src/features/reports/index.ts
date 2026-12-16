// The app's reports feature (the dashboard; the reports page comes later). It reads the website's reports feature
// through the bridge, plus two pure files of it that its index doesn't export: compute.ts (the totals, the team
// shares, the follow-up list, the manager's calendar) and rules.ts (who sees the dashboard). Same feature, another
// screen, like the tasks feature does.
export { DashboardScreen } from "./screens/dashboard-screen";
