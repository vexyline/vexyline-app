/**
 * What the artefact screen tells its renderers: whether the text is in
 * "select" mode (one plain selectable block). The toggle lives in the info
 * row (components/notebook/ArtifactMetaRow), not inside the body.
 */
import { createContext, useContext } from 'react';

export const ArtifactViewContext = createContext({ selecting: false });
export const useArtifactView = () => useContext(ArtifactViewContext);
