/**
 * Photos: an immersive, zoomable canvas (pinch, pan, double-tap). Size and
 * date are in the entry's info row (ArtifactMetaRow), shown once. No text yet (no OCR), so nothing to index
 * — assistants read photos through the vision step instead.
 */
import React, { memo } from 'react';
import { View, useWindowDimensions } from 'react-native';
import ZoomableImage from '../../../components/notebook/ZoomableImage';
import { useArtifactView } from './viewContext';

export const normalize = (artifact) => ({
  uri: artifact.uri || null,
  ratio: artifact.width && artifact.height ? artifact.width / artifact.height : 1,
  width: artifact.width || null,
  height: artifact.height || null,
  createdAt: artifact.createdAt || null,
  isEmpty: !artifact.uri,
});

export const Body = memo(function ImageBody({ data, theme }) {
  const { height: screenH } = useWindowDimensions();
  // Zoomed in, a drag moves the photo: the screen pauses its next/previous pull.
  const { onZoomChange, fill, pageHeight } = useArtifactView();
  // Round 95: the whole page under the header (a viewer), not 62% of the screen.
  const h = fill && pageHeight > 200 ? Math.round(pageHeight) : Math.round(screenH * 0.62);
  return (
    <View style={{ gap: 10 }}>
      <ZoomableImage uri={data.uri} ratio={data.ratio} height={h} backgroundColor="#050507" onZoomChange={onZoomChange} />
    </View>
  );
});

export const toPlainText = () => '';
