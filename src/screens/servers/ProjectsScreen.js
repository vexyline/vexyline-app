/**
 * PROJECTS — no page since round 96 ("Projects on the web should disappear completely … just open
 * right away the bottom sheet"). An old link to it opens the project's sheet and goes back.
 *   navigate('Projects', { instanceId, serverId?, entryId?, entryTitle? }) — kept for old links only;
 *   the app calls openProject(…) (components/projects/ProjectSheetHost).
 */
import { useEffect } from 'react';
import { useRoute, useNavigation } from '@react-navigation/native';
import { openProject } from '../../components/projects/ProjectSheetHost';

export default function ProjectsScreen() {
  const { params = {} } = useRoute();
  const navigation = useNavigation();
  useEffect(() => {
    if (params.instanceId) openProject(params);
    if (navigation.canGoBack()) navigation.goBack();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
