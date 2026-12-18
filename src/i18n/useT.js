/**
 * useT — the same resolver as useTranslation (i18n/safeT.js); kept so
 * existing imports work.
 *
 *   const t = useT();
 *   t('room.actions.invite', 'Invite')
 */
import { useTranslation } from './index';

export function useT() {
  return useTranslation();
}

export default useT;
