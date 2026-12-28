// `<canvas className="…">` as the website writes it, with the box that the website's styles give it. The app gives it to
// the tag once:   giveHost("canvas", (props) => <CanvasHost {...props} />)
import { use, type Ref } from "react";
import { HereCtx, kindOf, type Props } from "@/html";
import { CanvasTag } from "./tag";

export function CanvasHost(props: Props) {
  const here = use(HereCtx), kind = kindOf(here.kind, "canvas", props);
  if (kind.layout === "none") return null;
  return <CanvasTag ref={props.ref as Ref<HTMLCanvasElement>} width={props.width as number} height={props.height as number} style={kind.box} />;
}
