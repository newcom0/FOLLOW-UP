import { useContext } from "react";
import { initialWindowMetrics, SafeAreaInsetsContext } from "react-native-safe-area-context";

/** The phone's own edges (the clock, the line at the bottom), also where nobody gave them. */
export const useEdges = () => useContext(SafeAreaInsetsContext) ?? initialWindowMetrics?.insets ?? { top: 0, bottom: 0, left: 0, right: 0 };
