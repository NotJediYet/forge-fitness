import { router } from 'expo-router';
import { Alert } from 'react-native';

import { useDb } from '@/db/hooks';
import { deleteEntries, moveBlock, unlinkEntries } from '@/db/repo';
import type { DayEntry } from '@/domain/types';
import { useT } from '@/i18n';
import { useActionSheet } from '@/ui/action-sheet';

/** Context menu for an exercise inside a workout (long-press on the day log, "…" on the tracker). */
export function useEntryActions() {
  const db = useDb();
  const showSheet = useActionSheet();
  const { t, tn } = useT();

  const confirmRemove = (entry: DayEntry, onRemoved?: () => void) => {
    const remove = async () => {
      await deleteEntries(db, entry.date, [entry.id]);
      onRemoved?.();
    };
    if (entry.sets.length === 0) {
      remove();
      return;
    }
    Alert.alert(
      t('entry.removeTitle', { name: entry.exercise.name }),
      t('entry.removeMessage', { sets: tn('common.loggedSets', entry.sets.length) }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.remove'), style: 'destructive', onPress: remove },
      ],
    );
  };

  return (entry: DayEntry, opts: { onRemoved?: () => void; showMove?: boolean } = {}) => {
    showSheet({
      title: entry.exercise.name,
      options: [
        {
          label: entry.supersetId != null ? t('entry.addMoreToSuperset') : t('picker.titleSuperset'),
          icon: 'link',
          onPress: () => router.push({ pathname: '/superset', params: { entryId: String(entry.id) } }),
        },
        ...(entry.supersetId != null
          ? [
              {
                label: t('entry.removeFromSuperset'),
                icon: 'unlink' as const,
                onPress: () => unlinkEntries(db, entry.date, [entry.id]),
              },
            ]
          : []),
        ...(opts.showMove !== false
          ? [
              {
                label: t('common.moveUp'),
                icon: 'arrow-up' as const,
                onPress: () => moveBlock(db, entry.date, entry.id, -1),
              },
              {
                label: t('common.moveDown'),
                icon: 'arrow-down' as const,
                onPress: () => moveBlock(db, entry.date, entry.id, 1),
              },
            ]
          : []),
        {
          label: t('entry.historyRecords'),
          icon: 'stats-chart',
          onPress: () => router.push({ pathname: '/exercise/[id]', params: { id: String(entry.exerciseId) } }),
        },
        {
          label: t('entry.removeFromWorkout'),
          icon: 'trash',
          destructive: true,
          onPress: () => confirmRemove(entry, opts.onRemoved),
        },
      ],
    });
  };
}
