// The website's panel "notifications on this device", with the phone's words in its one row about the permission: there
// is no browser here that asks, and no lock beside an address. Refused for good, the row leads to the phone's settings.
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Linking } from "react-native";
import { useFmt } from "@/shared/lib/i18n";
import { useNotificationPermission } from "@/shared/pwa";
import { DeviceAlerts as Panel } from "@web/features/notifications/components/device-alerts";

type Row = ReactElement<{ title?: string; hint?: ReactNode; disabled?: boolean; onChange?: (on: boolean) => void; children?: ReactNode }>;

/** The same drawing, with other props for the row of this title. */
function change(node: ReactNode, title: string, props: Partial<Row["props"]>): ReactNode {
  if (!isValidElement(node)) return node;
  const el = node as Row;
  if (el.props.title === title) return cloneElement(el, props);
  // A tag of the website is a component here (html/hosts.tsx), with its name on it.
  const tag = typeof el.type === "string" || typeof (el.type as { tag?: string }).tag === "string";
  return tag && el.props.children ? cloneElement(el, undefined, Children.map(el.props.children, (c) => change(c, title, props))) : el;
}

export function DeviceAlerts() {
  const { tr } = useFmt(), permission = useNotificationPermission(), drawn = Panel();
  const title = tr("إشعارات النظام", "System notifications");
  if (permission === "default") return change(drawn, title, { hint: tr("سيسألك الهاتف عن السماح بها عند تفعيلها.", "The phone asks you to allow them when you turn this on.") });
  if (permission === "denied")
    return change(drawn, title, {
      hint: <span className="text-danger">{tr("أوقفتها في إعدادات الهاتف. فعّلها هنا لفتح الإعدادات، ثم اسمح بالإشعارات.", "They are off in the phone's settings. Turn this on to open the settings, then allow notifications.")}</span>,
      disabled: false,
      onChange: () => void Linking.openSettings().catch(() => {}),
    });
  return drawn;
}
