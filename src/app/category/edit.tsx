import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useDb } from '@/db/hooks';
import { createCategory, deleteCategory, getCategory, updateCategory } from '@/db/repo';
import { CATEGORY_PALETTE } from '@/db/seed';
import { useT } from '@/i18n';
import { createdCategoryStore } from '@/state/store';
import { AppText, Button, SectionHeader, TextField, tap } from '@/ui/primitives';
import { Header, Screen } from '@/ui/screen';
import { space, useTheme } from '@/ui/theme';
import { alert } from '@/ui/alert';

export default function CategoryEditScreen() {
  const theme = useTheme();
  const { t } = useT();
  const db = useDb();
  const params = useLocalSearchParams<{ id?: string }>();
  const editingId = params.id ? Number(params.id) : null;
  const [name, setName] = useState('');
  const [color, setColor] = useState(CATEGORY_PALETTE[0]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingId == null) return;
    getCategory(db, editingId).then((c) => {
      if (!c) return;
      setName(c.baseName);
      setColor(c.color);
    });
  }, [db, editingId]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) return alert(t('exerciseForm.nameRequired'), t('categoryForm.nameRequiredMessage'));
    setSaving(true);
    try {
      if (editingId != null) {
        await updateCategory(db, editingId, trimmed, color);
      } else {
        const id = await createCategory(db, trimmed, color);
        createdCategoryStore.set(id);
      }
      router.back();
    } catch (error) {
      alert(t('common.couldNotSave'), error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (editingId == null) return;
    alert(t('common.deleteNamed', { name }), t('categoryForm.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteCategory(db, editingId);
            router.dismissAll();
          } catch (error) {
            alert(t('categoryForm.notEmpty'), error instanceof Error ? error.message : String(error));
          }
        },
      },
    ]);
  };

  return (
    <Screen modal>
      <Header close title={editingId != null ? t('categoryForm.editTitle') : t('exerciseForm.newCategory')} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={styles.section}>
          <TextField
            label={t('exerciseForm.name')}
            value={name}
            onChangeText={setName}
            placeholder={t('categoryForm.example')}
            autoFocus={editingId == null}
            autoCapitalize="words"
          />
        </View>
        <SectionHeader title={t('categoryForm.color')} />
        <View style={styles.palette}>
          {CATEGORY_PALETTE.map((c) => {
            const active = c.toLowerCase() === color.toLowerCase();
            return (
              <Pressable
                key={c}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={t('categoryForm.colorLabel', { color: c })}
                onPress={() => {
                  tap();
                  setColor(c);
                }}
                style={[styles.swatch, { backgroundColor: c, borderColor: active ? theme.text : 'transparent' }]}>
                {active && <Ionicons name="checkmark" size={20} color="#fff" />}
              </Pressable>
            );
          })}
        </View>
        <View style={[styles.preview, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.previewDot, { backgroundColor: color }]} />
          <AppText variant="heading">{name.trim() || t('categoryForm.namePlaceholder')}</AppText>
        </View>
        <View style={[styles.section, { marginTop: space.xl }]}>
          <Button label={t('categoryForm.save')} icon="checkmark" size="lg" loading={saving} onPress={save} />
          {editingId != null && (
            <Button label={t('categoryForm.delete')} icon="trash-outline" variant="danger" onPress={remove} />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: space.lg, gap: space.md },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: space.lg },
  swatch: { width: 46, height: 46, borderRadius: 23, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    margin: space.lg,
    marginTop: space.xl,
    padding: space.lg,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  previewDot: { width: 14, height: 14, borderRadius: 7 },
});
