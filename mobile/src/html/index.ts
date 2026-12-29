// The website's screens on the phone. See ./element.tsx for how, and the README for the whole picture.
export { colorOf, type Style } from "./css/compute";
export { boxHere, draw, drawsClass, drawsWords, HereCtx, type Here } from "./element";
export { click, makeEvent, send, type PhoneEvent } from "./events";
export { giveHost, giveLinks, hostOf } from "./hosts";
export { icon } from "./icon";
export { kindOf, type Kind, type Props } from "./kinds";
export { motionOf } from "./motion";
export { Body, Marked, useBody, usePage } from "./page";
export { givePickers, type Pickers } from "./pickers";
export { givePictures, pictureOf } from "./picture";
export { createPortal, Over } from "./portal";
export { RoomBox, useRoomBox } from "./room";
export { Sticks } from "./sticky";
export { Stand, useKindOf, type As } from "./stand";
