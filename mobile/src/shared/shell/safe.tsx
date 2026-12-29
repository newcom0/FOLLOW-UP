// A page that goes wrong while it is drawn doesn't take the app with it: the website's own page for that is shown
// instead (app/error.tsx there), and its button starts from the first page again.
import { Component, type ReactNode } from "react";
import RouteError from "@web/app/error";
import { restart } from "@/shared/phone/address";

export class Safe extends Component<{ children: ReactNode }, { wrong: boolean; round: number }> {
  state = { wrong: false, round: 0 };
  static getDerivedStateFromError = () => ({ wrong: true });
  /** `location.reload()` of the website's code (shared/phone/browser.ts). */
  again = () => {
    if (this.state.wrong) restart("/");
    this.setState((s) => ({ wrong: false, round: s.round + 1 }));
  };
  componentDidMount() {
    window.addEventListener("reload", this.again);
  }
  componentWillUnmount() {
    window.removeEventListener("reload", this.again);
  }
  render() {
    return this.state.wrong ? <RouteError /> : <Again key={this.state.round}>{this.props.children}</Again>;
  }
}
/** Another key: everything in it is made anew. */
const Again = ({ children }: { children: ReactNode }) => children;
