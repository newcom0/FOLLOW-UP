"use client";

import { useEffect } from "react";
import { useLook } from "@/shared/lib/look";
import { useMusic } from "./choice";
import { pieceOf } from "./pieces";
import { listen, tune } from "./player";

/** The music of the open theme. It is once in the whole site (app/providers.tsx), so signing in does not interrupt it. */
export function Music() {
  const look = useLook();
  const { on, volume } = useMusic();
  useEffect(() => {
    listen();
    tune(pieceOf(look), { on, volume });
  }, [look, on, volume]);
  return null;
}
