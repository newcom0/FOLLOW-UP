// The monitoring feature's front door (the monitoring officer's notes and the CEO's inbox): others import only from here.
export { monitoringApi, type MonitoringApi } from "./api";
export { CeoInboxPage } from "./pages/ceo-inbox-page";
export { MonitoringPage } from "./pages/monitoring-page";
export { RequestTrackingPage } from "./pages/request-tracking-page";
export { ReportBuilderPage } from "./pages/report-builder-page";
export { RequestsPage } from "./pages/requests-page";
export type * from "./types";
export { NoteCard } from "./components/note-card";
export { NoteDialog, KIND as NOTE_KIND } from "./components/note-dialog";
export { NoteActions } from "./components/note-actions";
export { CeoAnswer } from "./components/ceo-answer";
export { NewRequestDialog } from "./components/new-request-dialog";
export { RequestActions } from "./components/request-actions";
export { ReportWriter } from "./components/report-writer";
export { canReturnAnswer, canSendRequests, canTrackRequests, canUseCeoInbox, canWriteNotes, REQUEST_STAGES, requestStage, type RequestStage } from "./rules";
