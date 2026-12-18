/**
 * JobsDock scoped to one room.
 *
 * Subscribes here, not in RoomScreen: progress ticks several times a second,
 * and selecting jobs in the screen would re-render the whole conversation on
 * every tick.
 *
 * `cancel` comes in as a prop because components don't import services.
 */
import React, { memo, useMemo } from 'react';
import { useSelector, shallowEqual } from 'react-redux';

import JobsDock from '../jobs/JobsDock';
import { useHostDockRows } from '../jobs/HostJobs';
import { makeSelectRoomJobs } from '../../store/slices/jobsSlice';

const NONE = [];

export default memo(function RoomJobsDock({
  roomId, theme, t, onOpenAll, onOpenJob, onCancel, hideKinds = NONE, hostRoomId = null,
}) {
  const select = useMemo(makeSelectRoomJobs, []);
  // shallowEqual: other rooms' ticks produce a new, equal, empty array.
  const jobs = useSelector(st => select(st, roomId), shallowEqual);

  // …and this room's work running on its host (round 52).
  const host = useHostDockRows({ enabled: !!hostRoomId, hostRoomId, hideKinds });
  const visible = useMemo(
    () => [...(hideKinds.length ? jobs.filter(j => !hideKinds.includes(j.kind)) : jobs), ...host.rows],
    [jobs, hideKinds, host.rows],
  );
  const cancel = (id) => { const r = host.rows.find(x => x.id === id); if (r) host.cancel(r); else onCancel?.(id); };
  const open = (j) => (j?.host ? onOpenAll?.() : onOpenJob?.(j));

  if (!visible.length) return null;
  return (
    <JobsDock
      jobs={visible}
      theme={theme}
      tr={t}
      onOpenAll={onOpenAll}
      onOpenJob={open}
      onCancel={cancel}
    />
  );
});
