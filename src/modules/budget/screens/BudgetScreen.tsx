import React, { useEffect, useCallback, useState, memo } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput,
  Alert, ScrollView,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useTheme }       from '../../../hooks/useTheme';
import { useBudgetStore } from '../../../store/budgetStore';
import { useCategoryStore } from '../../../store/categoryStore';
import { useTransactionStore } from '../../../store/transactionStore';
import { AppHeader } from '../../../components/AppHeader';
import { IconButton } from '../../../components/AppButton';
import { BottomSheet }  from '../../../components/BottomSheet';
import { useSafeBottomPadding } from '../../../hooks/useScreenPadding';
import { formatCurrency, formatPercent } from '../../../utils/currency';
import { useSettingsStore } from '../../../store/settingsStore';
import { envelopeSummary } from '../../../utils/envelopes';

const BudgetCard = memo(function BudgetCard({
  budget, onDelete,
}: { budget: any; onDelete: (id: number) => void }) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography } = useTheme();
  const percent = budget.amount > 0 ? (budget.spent / budget.amount) * 100 : 0;
  const overBudget = percent > 100;
  const nearLimit  = percent > 80;

  const barColor = overBudget ? colors.error : nearLimit ? colors.warning : colors.success;

  const confirmDelete = () => Alert.alert(
    t('budget.deleteTitle'),
    t('budget.deleteMessage'),
    [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => onDelete(budget.id) },
    ],
  );

  return (
    <Animated.View entering={FadeInDown.duration(300)}>
      <TouchableOpacity
        onLongPress={confirmDelete}
        activeOpacity={0.8}
        style={[{
          backgroundColor: colors.card,
          borderRadius:    borderRadius.xl,
          padding:         spacing.base,
          marginBottom:    spacing.sm,
          shadowColor:     '#000',
          shadowOffset:    { width: 0, height: 2 },
          shadowOpacity:   0.07,
          shadowRadius:    6,
          elevation:       2,
        }]}
      >
        <View style={styles.cardHeader}>
          <View style={[styles.iconWrap, { backgroundColor: `${budget.categoryColor ?? colors.primary}20` }]}>
            <Text style={{ fontSize: 20 }}>{budget.categoryIcon ?? '📊'}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[typography.styles.titleSmall, { color: colors.text }]}>
              {budget.categoryName ?? t('budget.allCategories')}
            </Text>
            <Text style={[typography.styles.caption, { color: colors.textSecondary }]}>
              {t('budget.spentOf', {
                spent: formatCurrency(budget.spent),
                amount: formatCurrency(budget.amount),
              })}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[typography.styles.titleSmall, {
              color: overBudget ? colors.error : nearLimit ? colors.warning : colors.text,
            }]}>
              {formatPercent(Math.min(percent, 100))}
            </Text>
            {overBudget && (
              <Text style={[typography.styles.caption, { color: colors.error }]}>
                {t('budget.exceeded')}
              </Text>
            )}
          </View>
          <IconButton
            name="delete"
            size={18}
            color={colors.textTertiary}
            onPress={confirmDelete}
            accessibilityLabel={t('a11y.deleteItem')}
          />
        </View>

        <View style={[styles.progressTrack, {
          backgroundColor: colors.surfaceVariant, marginTop: spacing.sm,
        }]}>
          <View style={[styles.progressFill, {
            width:           `${Math.min(percent, 100)}%`,
            backgroundColor: barColor,
          }]} />
        </View>

        <Text style={[typography.styles.caption, { color: colors.textSecondary, marginTop: spacing.xs }]}>
          {overBudget
            ? t('budget.exceededBy', { amount: formatCurrency(budget.spent - budget.amount) })
            : t('budget.remaining', { amount: formatCurrency(budget.amount - budget.spent) })}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
});

export function BudgetScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography } = useTheme();
  const budgets      = useBudgetStore(s => s.budgets);
  const isLoading    = useBudgetStore(s => s.isLoading);
  const loadBudgets  = useBudgetStore(s => s.loadBudgets);
  const addBudget    = useBudgetStore(s => s.addBudget);
  const deleteBudget = useBudgetStore(s => s.deleteBudget);
  const syncSpent    = useBudgetStore(s => s.syncSpent);
  const categories     = useCategoryStore(s => s.categories);
  const loadCategories = useCategoryStore(s => s.loadCategories);
  const currentMonth   = useTransactionStore(s => s.currentMonth);
  const monthIncome    = useTransactionStore(s => s.summary.income);
  const plannedIncome  = useSettingsStore(s => s.settings?.monthlyIncome ?? 0);
  // Envelope: usa a renda informada nas preferências ou, sem ela, o que entrou no mês.
  const income   = plannedIncome > 0 ? plannedIncome : monthIncome;
  const envelope = envelopeSummary(budgets, income);

  const [showModal, setShowModal] = useState(false);
  const [amount,    setAmount]    = useState('');
  const [catId,     setCatId]     = useState<number | undefined>();
  const [saving,    setSaving]    = useState(false);
  const bottomPad = useSafeBottomPadding(24);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    const init = async () => {
      await loadBudgets();
      await syncSpent(currentMonth.year, currentMonth.month);
    };
    init();
  }, [currentMonth, loadBudgets, syncSpent]);

  const handleAdd = useCallback(async () => {
    const amt = parseFloat(amount.replace(',', '.'));
    if (!amt || amt <= 0) {
      Alert.alert(t('common.warning'), t('budget.invalidAmount'));
      return;
    }
    setSaving(true);
    try {
      await addBudget({
        categoryId: catId,
        amount:     amt,
        period:     'monthly',
        startDate:  new Date().toISOString().slice(0, 10),
      });
      await syncSpent(currentMonth.year, currentMonth.month);
      setShowModal(false);
      setAmount('');
      setCatId(undefined);
    } catch {
      Alert.alert(t('common.error'), t('budget.createError'));
    } finally {
      setSaving(false);
    }
  }, [amount, catId, addBudget, syncSpent, currentMonth, t]);

  const handleDelete = useCallback((id: number) => { deleteBudget(id); }, [deleteBudget]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('budget.title')}
        onBack={() => navigation.goBack()}
        actions={[{ icon: 'add', onPress: () => setShowModal(true), color: colors.primary }]}
      />

      <FlatList
        data={budgets}
        keyExtractor={b => String(b.id)}
        contentContainerStyle={{ padding: spacing.base, paddingBottom: bottomPad + 40 }}
        refreshing={isLoading}
        onRefresh={loadBudgets}
        ListEmptyComponent={
          <View style={[styles.empty, {
            backgroundColor: colors.surfaceVariant,
            borderRadius: borderRadius.xl,
            padding: spacing['3xl'],
            marginTop: spacing['2xl'],
          }]}>
            <Text style={{ fontSize: 48, textAlign: 'center' }}>📊</Text>
            <Text style={[typography.styles.titleSmall, { color: colors.text, textAlign: 'center', marginTop: spacing.md }]}>
              {t('budget.noBudgets')}
            </Text>
            <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xs }]}>
              {t('budget.noBudgetsHint')}
            </Text>
          </View>
        }
        ListHeaderComponent={budgets.length > 0 && income > 0 ? (
          <View style={{
            backgroundColor: colors.card, borderRadius: borderRadius.xl,
            padding: spacing.base, marginBottom: spacing.base,
          }}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary }]}>
              {envelope.unallocated >= 0 ? t('budget.envelopeToAssign') : t('budget.envelopeOverAssigned')}
            </Text>
            <Text style={[typography.styles.headlineSmall, {
              color: envelope.unallocated >= 0 ? colors.text : colors.error, marginTop: 2,
            }]}>
              {formatCurrency(Math.abs(envelope.unallocated))}
            </Text>
            <View style={[styles.progressTrack, { backgroundColor: colors.surfaceVariant, marginTop: spacing.sm }]}>
              <View style={[styles.progressFill, {
                width: `${Math.min(100, (envelope.allocated / income) * 100)}%`,
                backgroundColor: envelope.unallocated >= 0 ? colors.primary : colors.error,
              }]} />
            </View>
            <Text style={[typography.styles.caption, { color: colors.textSecondary, marginTop: spacing.xs }]}>
              {t('budget.envelopeSummary', {
                allocated: formatCurrency(envelope.allocated),
                income: formatCurrency(income),
              })}
            </Text>
            <Text style={[typography.styles.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              {plannedIncome > 0 ? t('budget.envelopeIncomePlanned') : t('budget.envelopeIncomeActual')}
              {' · '}
              {t('budget.envelopeAvailable', { amount: formatCurrency(envelope.available) })}
            </Text>
          </View>
        ) : null}
        renderItem={({ item }) => (
          <BudgetCard budget={item} onDelete={handleDelete} />
        )}
      />

      {/* Modal de criar orçamento */}
      <BottomSheet
        visible={showModal}
        title={t('budget.newBudget')}
        onClose={() => setShowModal(false)}
      >
        <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
          {t('budget.limitAmount')}
        </Text>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder={t('common.amountPlaceholder')}
          placeholderTextColor={colors.placeholder}
          style={[{
            backgroundColor: colors.inputBackground,
            borderRadius: borderRadius.lg,
            padding: spacing.md,
            color: colors.inputText,
            marginBottom: spacing.lg,
          }, typography.styles.bodyLarge]}
        />

        <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
          {t('budget.categoryOptional')}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.xl }}>
          <TouchableOpacity
            onPress={() => setCatId(undefined)}
            style={[styles.catChip, {
              backgroundColor: !catId ? colors.primary : colors.surfaceVariant,
              borderRadius: borderRadius.full, marginRight: spacing.sm,
            }]}
          >
            <Text style={[typography.styles.labelMedium, { color: !catId ? colors.onPrimary : colors.textSecondary }]}>
              {t('budget.general')}
            </Text>
          </TouchableOpacity>
          {categories.map(c => (
            <TouchableOpacity
              key={c.id}
              onPress={() => setCatId(c.id)}
              style={[styles.catChip, {
                backgroundColor: catId === c.id ? colors.primary : colors.surfaceVariant,
                borderRadius: borderRadius.full, marginRight: spacing.sm,
              }]}
            >
              <Text style={{ fontSize: 14 }}>{c.icon ?? '📦'}</Text>
              <Text style={[typography.styles.labelSmall, {
                color: catId === c.id ? colors.onPrimary : colors.textSecondary, marginLeft: 4,
              }]}>
                {c.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <TouchableOpacity
            onPress={() => setShowModal(false)}
            style={[styles.btn, { backgroundColor: colors.surfaceVariant, flex: 1, borderRadius: borderRadius.full }]}
          >
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, textAlign: 'center' }]}>
              {t('common.cancel')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleAdd}
            disabled={saving}
            style={[styles.btn, { backgroundColor: colors.primary, flex: 1, borderRadius: borderRadius.full }]}
          >
            <Text style={[typography.styles.labelLarge, { color: colors.onPrimary, textAlign: 'center' }]}>
              {saving ? '...' : t('common.create')}
            </Text>
          </TouchableOpacity>
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1 },
  header:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addBtn:      { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  cardHeader:  { flexDirection: 'row', alignItems: 'center' },
  iconWrap:    { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill:  { height: '100%', borderRadius: 3 },
  overlay:     { flex: 1, justifyContent: 'flex-end' },
  sheet:       {},
  empty:       { alignItems: 'center' },
  catChip:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6 },
  btn:         { padding: 12 },
});
