import type { MachineProfileRead } from '../../api/types';
import { useI18n } from '../../i18n';
import ConfirmDialog from '../ui/ConfirmDialog';

/** Asks before a machine profile is deleted, and says what it is used for. */
export default function DeleteProfileDialog({
  profile,
  onConfirm,
  onClose,
}: {
  profile: Pick<MachineProfileRead, 'name' | 'project_count'>;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <ConfirmDialog
      title={t('app.machines.deleteQuestion', { name: profile.name })}
      action={t('common.delete')}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      {profile.project_count > 0
        ? t('app.machines.deleteUsed', { count: profile.project_count })
        : t('app.machines.deleteUnused')}
    </ConfirmDialog>
  );
}
