// What a screen reader says of a planet and can do with it: the same as with a circle of the usual map (circle.tsx). A
// press comes from the planet's own Pressable.
import type { AccessibilityActionEvent, AccessibilityProps } from "react-native";
import type { MapNode } from "@web/shared/ui/nodes/node-map";

export type Spoken = AccessibilityProps & { onAccessibilityAction?: (e: AccessibilityActionEvent) => void };
export const spoken = (node: MapNode, hub: boolean, root: boolean, details: string, onDetails: () => void): Spoken => ({
  accessibilityRole: node.checked !== undefined ? "checkbox" : node.href ? "link" : "button",
  accessibilityLabel: [node.label, root ? undefined : node.note, node.hint ?? (node.badge ? String(node.badge) : undefined)].filter(Boolean).join("، "),
  accessibilityState: { checked: node.checked, expanded: hub || undefined, selected: hub || undefined, disabled: !node.press && !node.href && !hub ? true : undefined },
  accessibilityActions: [{ name: "details", label: details }],
  onAccessibilityAction: (e) => {
    if (e.nativeEvent.actionName === "details") onDetails();
  },
});
