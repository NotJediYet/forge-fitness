import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ExerciseRow } from '@/components/exercise-row';
import { useLiveQuery } from '@/db/hooks';
import { listCategories, listExercises } from '@/db/repo';
import { useT } from '@/i18n';
import { useActionSheet } from '@/ui/action-sheet';
import { AppText, EmptyState, IconButton, SearchField } from '@/ui/primitives';
import { Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';

export default function ExercisesScreen() {
  const theme = useTheme();
  const { t, tn } = useT();
  const showSheet = useActionSheet();
  const [query, setQuery] = useState('');
  const { data: categories } = useLiveQuery((d) => listCategories(d), []);
  const { data: exercises } = useLiveQuery((d) => listExercises(d), []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return (exercises ?? []).filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.baseName.toLowerCase().includes(q) ||
        e.categoryName.toLowerCase().includes(q),
    );
  }, [exercises, query]);

  const addMenu = () =>
    showSheet({
      title: t('library.addTitle'),
      options: [
        { label: t('exerciseForm.newTitle'), icon: 'barbell-outline', onPress: () => router.push('/exercise/edit') },
        {
          label: t('exerciseForm.newCategory'),
          icon: 'pricetags-outline',
          onPress: () => router.push('/category/edit'),
        },
      ],
    });

  return (
    <Screen>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <AppText variant="display">{t('library.title')}</AppText>
          <AppText variant="label" tone="muted">
            {exercises
              ? `${tn('common.exercises', exercises.length)} · ${tn('library.categories', categories?.length ?? 0)}`
              : ' '}
          </AppText>
        </View>
        <IconButton icon="add" label={t('library.addLabel')} tone="accent" onPress={addMenu} />
      </View>
      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
        <SearchField value={query} onChangeText={setQuery} placeholder={t('library.search')} />
      </View>

      {query.trim() ? (
        <FlatList
          data={results}
          keyExtractor={(e) => String(e.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 120 }}
          renderItem={({ item }) => <ExerciseRow exercise={item} showCategory />}
          ListEmptyComponent={
            <EmptyState
              icon="search"
              title={t('library.noMatches')}
              message={t('library.noMatchesMessage', { name: query.trim() })}>
              <Pressable
                onPress={() => router.push({ pathname: '/exercise/edit', params: { name: query.trim() } })}
                style={[styles.createRow, { backgroundColor: theme.accentSoft }]}>
                <Ionicons name="add-circle" size={20} color={theme.accentText} />
                <AppText variant="label" tone="accent">
                  {t('picker.create', { name: query.trim() })}
                </AppText>
              </Pressable>
            </EmptyState>
          }
        />
      ) : (
        <ScrollView contentContainerStyle={styles.grid}>
          {categories?.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={`${c.name}, ${tn('common.exercises', c.exerciseCount)}`}
              onPress={() => router.push({ pathname: '/category/[id]', params: { id: String(c.id) } })}
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 },
              ]}>
              <View style={[styles.tileGlow, { backgroundColor: c.color }]} />
              <View style={[styles.tileIcon, { backgroundColor: c.color }]}>
                <AppText style={styles.tileInitial}>{c.name.slice(0, 1).toUpperCase()}</AppText>
              </View>
              <View style={{ gap: 2 }}>
                <AppText variant="heading" numberOfLines={1}>
                  {c.name}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {tn('common.exercises', c.exerciseCount)}
                </AppText>
              </View>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/category/edit')}
            style={({ pressed }) => [
              styles.tile,
              styles.newTile,
              { borderColor: theme.border },
              pressed && { opacity: 0.7 },
            ]}>
            <Ionicons name="add" size={26} color={theme.textMuted} />
            <AppText variant="label" tone="muted">
              {t('exerciseForm.newCategory')}
            </AppText>
          </Pressable>
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, padding: space.lg, paddingBottom: 120 },
  tile: {
    flexBasis: '46%',
    flexGrow: 1,
    height: 120,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.lg,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  tileGlow: { position: 'absolute', right: -30, top: -30, width: 100, height: 100, borderRadius: 50, opacity: 0.16 },
  tileIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileInitial: { color: '#fff', fontWeight: '900', fontSize: 17 },
  newTile: { alignItems: 'center', justifyContent: 'center', gap: 4, borderStyle: 'dashed', borderWidth: 1.5 },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: radius.pill,
  },
});
