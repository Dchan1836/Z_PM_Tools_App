import { createSlice } from "@reduxjs/toolkit";

const uiSlice = createSlice({
  name: "ui",
  initialState: {
    page: "dashboard",
    focusTaskId: "",
    error: "",
    notice: "",
    pending: null,
    mailOpen: false,
    meetingNotes: null,
    workflowDraft: null,
    trackerDraft: null,
    screenContext: null,
  },
  reducers: {
    go(state, action) {
      state.page = action.payload.page;
      state.focusTaskId = action.payload.taskId || "";
      state.error = "";
      state.notice = "";
      state.meetingNotes = null;
      state.workflowDraft = null;
      state.trackerDraft = null;
      if (action.payload.page !== "search") state.screenContext = null;
    },
    startMeetingFromNotes(state, action) {
      state.page = "meetings";
      state.focusTaskId = "";
      state.error = "";
      state.notice = "";
      state.meetingNotes = { id: action.payload.id, notes: action.payload.notes };
      state.workflowDraft = null;
      state.trackerDraft = null;
      state.screenContext = null;
    },
    clearMeetingNotes(state) {
      state.meetingNotes = null;
    },
    startWorkflowDraft(state, action) {
      state.page = "workflows";
      state.focusTaskId = "";
      state.error = "";
      state.notice = "";
      state.meetingNotes = null;
      state.workflowDraft = { id: action.payload.id, workflow: action.payload.workflow };
      state.trackerDraft = null;
      state.screenContext = null;
    },
    clearWorkflowDraft(state) {
      state.workflowDraft = null;
    },
    startTrackerDraft(state, action) {
      state.page = "trackers";
      state.focusTaskId = "";
      state.error = "";
      state.notice = "";
      state.meetingNotes = null;
      state.workflowDraft = null;
      state.trackerDraft = { id: action.payload.id, tracker: action.payload.tracker };
      state.screenContext = null;
    },
    clearTrackerDraft(state) {
      state.trackerDraft = null;
    },
    setScreenContext(state, action) {
      state.screenContext = action.payload || null;
    },
    setError(state, action) {
      state.error = action.payload || "";
    },
    setNotice(state, action) {
      state.notice = action.payload || "";
    },
    setPending(state, action) {
      state.pending = action.payload;
    },
    setMailOpen(state, action) {
      state.mailOpen = action.payload;
    },
  },
});

export const {
  go,
  startMeetingFromNotes,
  clearMeetingNotes,
  startWorkflowDraft,
  clearWorkflowDraft,
  startTrackerDraft,
  clearTrackerDraft,
  setScreenContext,
  setError,
  setNotice,
  setPending,
  setMailOpen,
} = uiSlice.actions;
export default uiSlice.reducer;
