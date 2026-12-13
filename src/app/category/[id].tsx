import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, View } from 'react-native';

import { ExerciseRow } from '@/components/exercise-row';
import { useLiveQuery } from '@/db/hooks';
import { getCategory, listExercises } from '@/db/repo';
import { useT } from '@/i18n';
import { Button, Dot, EmptyState, IconButton } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { space } from '@/ui/theme';

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const categoryId = Number(id);
  const { t, tn } = useT();
  const { data: category, loading } = useLiveQuery((d) => getCategory(d, categoryId), [categoryId]);
  const { data: exercises } = useLiveQuery((d) => listExercises(d, { categoryId }), [categoryId]);

  const addExercise = () => router.push({ pathname: '/exercise/edit', params: { categoryId: String(categoryId) } });

  if (!loading && !category) {
    return (
      <Screen>
        <Header back title={t('exerciseForm.category')} />
        <EmptyState icon="pricetags-outline" title={t('category.notFound')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header
        back
        title={category?.name ?? ''}
        subtitle={exercises ? tn('common.exercises', exercises.length) : undefined}
        right={
          <>
            {category && <Dot color={category.color} size={12} />}
            <IconButton
              icon="color-palette-outline"
              label={t('categoryForm.editTitle')}
              onPress={() => router.push({ pathname: '/category/edit', params: { id: String(categoryId) } })}
            />
            <IconButton icon="add" label={t('exerciseForm.newTitle')} tone="accent" onPress={addExercise} />
          </>
        }
      />
      <FlatList
        data={exercises ?? []}
        keyExtractor={(e) => String(e.id)}
        contentContainerStyle={{ paddingBottom: 60 }}
        renderItem={({ item }) => <ExerciseRow exercise={item} />}
        ListEmptyComponent={
          exercises ? (
            <EmptyState icon="barbell-outline" title={t('category.empty')} message={t('category.emptyMessage')}>
              <View style={{ paddingHorizontal: space.xl }}>
                <Button label={t('exerciseForm.newTitle')} icon="add" onPress={addExercise} />
              </View>
            </EmptyState>
          ) : undefined
        }
      />
    </Screen>
  );
}
