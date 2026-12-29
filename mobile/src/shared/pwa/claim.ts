// The website's list of what was alerted for already (so nothing rings twice). A phone has one app and no other tabs: nobody
// has to wait a moment for the tab that is looked at, and in the background the phone's clocks may not even move.
import { claimAlerts as claim } from "@web/shared/pwa/claim";

export const claimAlerts = (keys: string[], _background?: boolean) => claim(keys, false);
