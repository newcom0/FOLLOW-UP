// The same as ./jsx-runtime.ts, while the app is being written.
import type { ElementType, Key } from "react";
import * as React from "react/jsx-dev-runtime";
import { hostOf } from "./hosts";

type Dev = (type: ElementType, props: object, key: Key | undefined, many: boolean, source: unknown, self: unknown) => unknown;
export const jsxDEV: Dev = (type, props, key, many, source, self) => (React as unknown as { jsxDEV: Dev }).jsxDEV(typeof type === "string" ? (hostOf(type) as unknown as ElementType) : type, props, key, many, source, self);
export const Fragment = React.Fragment;
