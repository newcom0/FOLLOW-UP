"use client";

import { useEffect } from "react";
import { useLook } from "@/shared/lib/look";
import { useMusic } from "./choice";
import { pieceOf } from "./pieces";
import { listen, tune } from "./player";
import { listenPress } from "./press";

/** The music of the open theme, and the sound of its circles. It is once in the whole site (app/providers.tsx), so signing in does not interrupt it. */
export function Music() {
  const look = useLook();
  const { on, volume, pieces } = useMusic();
  const chosen = pieces[look];
  useEffect(() => {
    listen();
    tune(pieceOf(look, chosen), { on, volume });
  }, [look, chosen, on, volume]);
  useEffect(() => listenPress(look), [look]);
  return null;
}
