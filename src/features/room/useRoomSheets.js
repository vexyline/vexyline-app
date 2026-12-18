import { useMemo, useRef, useState } from 'react';

/**
 * Sheet visibility, with lazy mounting.
 *
 * `touched` records which sheets have ever been opened. A sheet that has never
 * been opened isn't rendered at all — mounting three BottomSheets (each a
 * Modal plus a PanResponder plus a full-height layout pass) on entry is a
 * large part of the delay getting into a room. Once opened, a sheet stays
 * mounted so reopening costs nothing.
 */
export function useRoomSheets() {
  const [info, setInfo]         = useState(false);
  const [infoRename, setRename] = useState(false);
  const [actions, setActions]   = useState(false);
  const [settings, setSettings] = useState(false);
  const [attach, setAttach]     = useState(false);
  const [sttPicker, setStt]     = useState(false);
  const [translateFor, setTranslateFor] = useState(null);
  const [assistantPicker, setAssistantPicker] = useState(false);
  const [selectFor, setSelectFor] = useState(null);       // message shown as selectable text

  const touched = useRef({ info: false, actions: false, settings: false });
  const mark = (key) => { touched.current[key] = true; };

  const api = useMemo(() => ({
    info, infoRename, actions, settings, attach, sttPicker, translateFor,
    mounted: touched.current,

    openInfo:     () => { mark('info'); setRename(false); setInfo(true); },
    openRename:   () => { mark('info'); setRename(true);  setInfo(true); },
    closeInfo:    () => setInfo(false),

    openActions:  () => { mark('actions'); setActions(true); },
    closeActions: () => setActions(false),

    openSettings: () => { mark('settings'); setSettings(true); },
    closeSettings: () => setSettings(false),

    toggleAttach: () => setAttach(v => !v),
    closeAttach:  () => setAttach(false),

    openStt:  () => setStt(true),
    closeStt: () => setStt(false),

    openTranslatePicker: setTranslateFor,
    selectFor,
    openSelect: setSelectFor,
    closeSelect: () => setSelectFor(null),
    assistantPicker,
    // After the actions sheet has finished closing: two native Modals opening
    // together left the picker BEHIND the first one.
    openAssistantPicker: () => setTimeout(() => setAssistantPicker(true), 300),
    closeAssistantPicker: () => setAssistantPicker(false),
    closeTranslatePicker: () => setTranslateFor(null),
  }), [info, infoRename, actions, settings, attach, sttPicker, translateFor]);

  return api;
}

export default useRoomSheets;
