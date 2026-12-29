// The website's own rules (one voice message at a time, who listened to what, the next one plays by itself). The last one
// sends an event to the next message: here the phone's elements learn to pass it on.
import "@/shared/phone/element-events";

export * from "@web/features/chat/components/voice-playback";
