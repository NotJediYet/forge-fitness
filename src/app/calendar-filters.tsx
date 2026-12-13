import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useLiveQuery } from '@/db/hooks';
import { listCategories, listExercises } from '@/db/repo';
import { useT } from '@/i18n';
import { isFiltered } from '@/state/calendar';
import { calendarFilterStore } from '@/state/store';
import { AppText, Button, Card, Checkbox, Dot, ListRow, SectionHeader, Segmented, tap } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';

export default function CalendarFiltersScreen() {
  const theme = useTheme();
  const { t } = useT();
  const filter = calendarFilterStore.useStore();
  const { data: categories } = useLiveQuery((d) => listCategories(d), []);
  const { data: exercises } = useLiveQuery((d) => listExercises(d), []);
  const chosenExercises = (exercises ?? []).filter((e) => filter.exerciseIds.includes(e.id));

  const toggleCategory = (id: number) =>
    calendarFilterStore.set((f) => ({
      ...f,
      categoryIds: f.categoryIds.includes(id) ? f.categoryIds.filter((x) => x !== id) : [...f.categoryIds, id],
    }));

  const removeExercise = (id: number) =>
    calendarFilterStore.set((f) => ({ ...f, exerciseIds: f.exerciseIds.filter((x) => x !== id) }));

  return (
    <Screen modal>
      <Header close title={t('filters.title')} subtitle={t('filters.subtitle')} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <View style={{ paddingHorizontal: space.lg }}>
          <Segmented
            value={filter.view}
            onChange={(view) => calendarFilterStore.set((f) => ({ ...f, view }))}
            options={[
              { value: 'month', label: t('filters.monthView'), icon: 'calendar-outline' },
              { value: 'list', label: t('filters.listView'), icon: 'list-outline' },
            ]}
          />
        </View>

        <SectionHeader title={t('filters.category')} />
        <Card style={styles.card}>
          {categories?.map((c) => {
            const checked = filter.categoryIds.includes(c.id);
            return (
              <ListRow
                key={c.id}
                title={c.name}
                onPress={() => {
                  tap();
                  toggleCategory(c.id);
                }}
                left={<Dot color={c.color} size={14} />}
                right={<Checkbox checked={checked} color={c.color} />}
              />
            );
          })}
        </Card>

        <SectionHeader
          title={t('filters.exercise')}
          action={
            <Pressable
              hitSlop={8}
              onPress={() => router.push({ pathname: '/exercise-picker', params: { mode: 'filter' } })}
              style={styles.inlineAction}>
              <Ionicons name="add" size={16} color={theme.accentText} />
              <AppText variant="label" tone="accent">
                {t('track.add')}
              </AppText>
            </Pressable>
          }
        />
        {chosenExercises.length === 0 ? (
          <AppText tone="faint" style={{ paddingHorizontal: space.xl }}>
            {t('filters.exerciseHint')}
          </AppText>
        ) : (
          <View style={styles.chipWrap}>
            {chosenExercises.map((e) => (
              <Pressable
                key={e.id}
                accessibilityLabel={t('filters.removeFilter', { name: e.name })}
                onPress={() => removeExercise(e.id)}
                style={[styles.exerciseChip, { backgroundColor: theme.surfaceAlt }]}>
                <Dot color={e.categoryColor} />
                <AppText variant="label">{e.name}</AppText>
                <Ionicons name="close" size={15} color={theme.textMuted} />
              </Pressable>
            ))}
          </View>
        )}

        <View style={{ padding: space.lg, gap: space.sm, marginTop: space.lg }}>
          <Button label={t('common.done')} size="lg" onPress={() => router.back()} />
          {isFiltered(filter) && (
            <Button
              label={t('filters.clearAll')}
              variant="secondary"
              onPress={() => calendarFilterStore.set((f) => ({ ...f, categoryIds: [], exerciseIds: [] }))}
            />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.lg },
  inlineAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.lg },
  exerciseChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: radius.pill,
  },
});
