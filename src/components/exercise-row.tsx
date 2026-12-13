import { router } from 'expo-router';
import { Alert } from 'react-native';

import { useDb } from '@/db/hooks';
import { deleteExercise, getExerciseUsage } from '@/db/repo';
import { getExerciseType } from '@/domain/exerciseTypes';
import type { ExerciseWithCategory } from '@/domain/types';
import { useT } from '@/i18n';
import { useActionSheet } from '@/ui/action-sheet';
import { Dot, IconButton, ListRow } from '@/ui/primitives';

/** Library row with an overflow menu (edit / history / delete). */
export function ExerciseRow({ exercise, showCategory }: { exercise: ExerciseWithCategory; showCategory?: boolean }) {
  const db = useDb();
  const showSheet = useActionSheet();
  const { t, tn } = useT();

  const open = () => router.push({ pathname: '/exercise/[id]', params: { id: String(exercise.id) } });
  const edit = () => router.push({ pathname: '/exercise/edit', params: { id: String(exercise.id) } });
  const remove = async () => {
    const usage = await getExerciseUsage(db, exercise.id);
    Alert.alert(
      t('common.deleteNamed', { name: exercise.name }),
      usage.sets > 0
        ? t('exerciseForm.deleteWithHistory', {
            sets: tn('common.loggedSets', usage.sets),
            workouts: tn('common.workouts', usage.sessions),
          })
        : t('exerciseForm.deleteNoHistory'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.delete'), style: 'destructive', onPress: () => deleteExercise(db, exercise.id) },
      ],
    );
  };

  const menu = () =>
    showSheet({
      title: exercise.name,
      options: [
        { label: t('library.historyRecords'), icon: 'stats-chart', onPress: open },
        { label: t('exerciseForm.editTitle'), icon: 'create-outline', onPress: edit },
        { label: t('exerciseForm.delete'), icon: 'trash', destructive: true, onPress: remove },
      ],
    });

  const type = getExerciseType(exercise.type).label;
  return (
    <ListRow
      title={exercise.name}
      subtitle={showCategory ? `${exercise.categoryName} · ${type}` : type}
      left={<Dot color={exercise.categoryColor} size={10} />}
      onPress={open}
      onLongPress={menu}
      right={
        <IconButton
          icon="ellipsis-vertical"
          label={t('common.optionsFor', { name: exercise.name })}
          tone="plain"
          size={34}
          onPress={menu}
        />
      }
    />
  );
}
