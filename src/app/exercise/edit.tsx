import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useDb, useLiveQuery } from '@/db/hooks';
import {
  createExercise,
  deleteExercise,
  getExercise,
  getExerciseUsage,
  listCategories,
  updateExercise,
} from '@/db/repo';
import { EXERCISE_TYPES, fieldLabel, getExerciseType, hasField } from '@/domain/exerciseTypes';
import { unitLabel } from '@/domain/units';
import { useT } from '@/i18n';
import type { DistanceUnit, ExerciseType, WeightUnit } from '@/domain/types';
import { useSettings } from '@/state/settings';
import { createdCategoryStore } from '@/state/store';
import { AppText, Button, Chip, IconButton, SectionHeader, TextField, tap } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { radius, space, useTheme } from '@/ui/theme';

const COMMON_TYPES: ExerciseType[] = ['weight_reps', 'distance_time'];

export default function ExerciseEditScreen() {
  const theme = useTheme();
  const db = useDb();
  const { settings } = useSettings();
  const { t, tn } = useT();
  const params = useLocalSearchParams<{ id?: string; categoryId?: string; name?: string }>();
  const editingId = params.id ? Number(params.id) : null;

  const [name, setName] = useState(params.name ?? '');
  const [notes, setNotes] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(params.categoryId ? Number(params.categoryId) : null);
  const [type, setType] = useState<ExerciseType>('weight_reps');
  const [weightUnit, setWeightUnit] = useState<WeightUnit | null>(null);
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit | null>(null);
  const [originalType, setOriginalType] = useState<ExerciseType | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);

  const { data: categories } = useLiveQuery((d) => listCategories(d), []);

  useEffect(() => {
    if (editingId == null) return;
    getExercise(db, editingId).then((e) => {
      if (!e) return;
      setName(e.baseName);
      setNotes(e.notes ?? '');
      setCategoryId(e.categoryId);
      setType(e.type);
      setOriginalType(e.type);
      setWeightUnit(e.weightUnit);
      setDistanceUnit(e.distanceUnit);
    });
  }, [db, editingId]);

  // Auto-select a category created from this form.
  useEffect(
    () =>
      createdCategoryStore.subscribe(() => {
        const id = createdCategoryStore.get();
        if (id == null) return;
        setCategoryId(id);
        createdCategoryStore.set(null);
      }),
    [],
  );

  const save = async (addAnother: boolean) => {
    const trimmed = name.trim();
    if (!trimmed) return Alert.alert(t('exerciseForm.nameRequired'), t('exerciseForm.nameRequiredMessage'));
    if (categoryId == null)
      return Alert.alert(t('exerciseForm.categoryRequired'), t('exerciseForm.categoryRequiredMessage'));
    const input = {
      name: trimmed,
      categoryId,
      type,
      notes: notes.trim() || null,
      weightUnit: hasField(type, 'weight') ? weightUnit : null,
      distanceUnit: hasField(type, 'distance') ? distanceUnit : null,
    };
    setSaving(true);
    try {
      if (editingId != null) await updateExercise(db, editingId, input);
      else await createExercise(db, input);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (addAnother) {
        setName('');
        setNotes('');
        setSavedCount((n) => n + 1);
      } else {
        router.back();
      }
    } catch (error) {
      Alert.alert(t('common.couldNotSave'), error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (editingId == null) return;
    const usage = await getExerciseUsage(db, editingId);
    Alert.alert(
      t('common.deleteNamed', { name }),
      usage.sets > 0
        ? t('exerciseForm.deleteWithHistory', {
            sets: tn('common.loggedSets', usage.sets),
            workouts: tn('common.workouts', usage.sessions),
          })
        : t('exerciseForm.deleteNoHistory'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            await deleteExercise(db, editingId);
            router.dismissAll();
          },
        },
      ],
    );
  };

  const typeOption = (id: ExerciseType) => {
    const def = getExerciseType(id);
    const active = id === type;
    return (
      <Pressable
        key={id}
        accessibilityRole="radio"
        accessibilityState={{ selected: active }}
        onPress={() => {
          tap();
          setType(id);
        }}
        style={[
          styles.typeCard,
          { backgroundColor: theme.surface, borderColor: active ? theme.accent : theme.border },
          active && { backgroundColor: theme.accentSoft },
        ]}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" style={{ fontSize: 15.5 }}>
            {def.label}
          </AppText>
          <AppText variant="caption" tone="muted">
            {def.example}
          </AppText>
        </View>
        <View style={styles.fieldTags}>
          {def.fields.map((f) => (
            <View key={f} style={[styles.fieldTag, { backgroundColor: active ? theme.accent : theme.surfaceAlt }]}>
              <AppText
                variant="caption"
                style={{ color: active ? theme.onAccent : theme.textMuted, fontWeight: '700' }}>
                {fieldLabel(f)}
              </AppText>
            </View>
          ))}
        </View>
      </Pressable>
    );
  };

  return (
    <Screen modal>
      <Header
        close
        title={editingId != null ? t('exerciseForm.editTitle') : t('exerciseForm.newTitle')}
        subtitle={savedCount > 0 ? tn('exerciseForm.added', savedCount) : undefined}
        right={
          editingId == null ? (
            <IconButton
              icon="duplicate-outline"
              label={t('exerciseForm.saveAndAddAnother')}
              onPress={() => save(true)}
            />
          ) : undefined
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.section}>
            <TextField
              label={t('exerciseForm.name')}
              value={name}
              onChangeText={setName}
              placeholder={t('exerciseForm.namePlaceholder')}
              autoFocus={editingId == null && !params.name}
              autoCapitalize="words"
              returnKeyType="done"
            />
            <TextField
              label={t('exerciseForm.notes')}
              hint={t('common.optional')}
              value={notes}
              onChangeText={setNotes}
              placeholder={t('exerciseForm.notesPlaceholder')}
              multiline
            />
          </View>

          <SectionHeader
            title={t('exerciseForm.category')}
            action={
              <Pressable
                onPress={() => router.push('/category/edit')}
                hitSlop={8}
                style={styles.inlineAction}
                accessibilityRole="button">
                <Ionicons name="add" size={16} color={theme.accentText} />
                <AppText variant="label" tone="accent">
                  {t('exerciseForm.newCategory')}
                </AppText>
              </Pressable>
            }
          />
          <View style={styles.chipWrap}>
            {categories?.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                color={c.color}
                selected={categoryId === c.id}
                onPress={() => setCategoryId(c.id)}
              />
            ))}
          </View>

          <SectionHeader title={t('exerciseForm.trackingType')} />
          <View style={styles.section}>
            <AppText variant="caption" tone="faint" style={{ marginTop: -4 }}>
              {t('exerciseForm.mostUsed')}
            </AppText>
            {COMMON_TYPES.map(typeOption)}
            <AppText variant="caption" tone="faint" style={{ marginTop: space.sm }}>
              {t('exerciseForm.moreTypes')}
            </AppText>
            {EXERCISE_TYPES.filter((d) => !COMMON_TYPES.includes(d.id)).map((d) => typeOption(d.id))}
            {originalType && originalType !== type && (
              <AppText variant="caption" tone="muted">
                {t('exerciseForm.typeChangeNote')}
              </AppText>
            )}
          </View>

          {hasField(type, 'weight') && (
            <>
              <SectionHeader title={t('exerciseForm.weightUnit')} />
              <View style={styles.chipWrap}>
                <Chip
                  label={t('exerciseForm.defaultUnit', { unit: unitLabel(settings.weightUnit) })}
                  selected={weightUnit == null}
                  onPress={() => setWeightUnit(null)}
                />
                <Chip label={unitLabel('kg')} selected={weightUnit === 'kg'} onPress={() => setWeightUnit('kg')} />
                <Chip label={unitLabel('lb')} selected={weightUnit === 'lb'} onPress={() => setWeightUnit('lb')} />
              </View>
            </>
          )}
          {hasField(type, 'distance') && (
            <>
              <SectionHeader title={t('exerciseForm.distanceUnit')} />
              <View style={styles.chipWrap}>
                <Chip
                  label={t('exerciseForm.defaultUnit', { unit: unitLabel(settings.distanceUnit) })}
                  selected={distanceUnit == null}
                  onPress={() => setDistanceUnit(null)}
                />
                <Chip label={unitLabel('km')} selected={distanceUnit === 'km'} onPress={() => setDistanceUnit('km')} />
                <Chip label={unitLabel('mi')} selected={distanceUnit === 'mi'} onPress={() => setDistanceUnit('mi')} />
                <Chip label={unitLabel('m')} selected={distanceUnit === 'm'} onPress={() => setDistanceUnit('m')} />
              </View>
            </>
          )}

          <View style={[styles.section, { marginTop: space.xxl }]}>
            <Button
              label={editingId != null ? t('exerciseForm.saveChanges') : t('exerciseForm.save')}
              icon="checkmark"
              size="lg"
              loading={saving}
              onPress={() => save(false)}
            />
            {editingId == null && (
              <Button
                label={t('exerciseForm.saveAndAddAnotherShort')}
                icon="duplicate-outline"
                variant="secondary"
                onPress={() => save(true)}
              />
            )}
            {editingId != null && (
              <Button label={t('exerciseForm.delete')} icon="trash-outline" variant="danger" onPress={confirmDelete} />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 60 },
  section: { paddingHorizontal: space.lg, gap: space.md },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.lg },
  inlineAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  fieldTags: { flexDirection: 'row', gap: 4 },
  fieldTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
});
