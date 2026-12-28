// What `<div className="…">` in the website's files and in the app's means: see ./element.tsx. The compiler
// (babel.config.js) points both folders' JSX here.
import type { ElementType, Key } from "react";
import * as React from "react/jsx-runtime";
import { hostOf } from "./hosts";

const real = (type: ElementType) => (typeof type === "string" ? (hostOf(type) as unknown as ElementType) : type);
export const jsx = (type: ElementType, props: object, key?: Key) => React.jsx(real(type), props, key);
export const jsxs = (type: ElementType, props: object, key?: Key) => React.jsxs(real(type), props, key);
export const Fragment = React.Fragment;
