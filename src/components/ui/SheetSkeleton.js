// components/ui/SheetSkeleton.js — list rows while a sheet's content loads (pulsing; see Skeleton.js).
import React, { memo } from 'react';
import Skeleton from './Skeleton';

const SheetSkeleton = memo(function SheetSkeleton({ rows = 8, rowH = 56, gap = 1 }) {
  return <Skeleton.Rows rows={rows} rowH={rowH} gap={gap} />;
});
export default SheetSkeleton;
