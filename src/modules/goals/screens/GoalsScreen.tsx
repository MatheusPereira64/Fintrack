import React, { useEffect, useCallback, useState, memo } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput,
  Alert, Platform,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { useTheme }     from '../../../hooks/useTheme';
import { useGoalStore } from '../../../store/goalStore';
import { AppHeader }    from '../../../components/AppHeader';
import { BottomSheet }  from '../../../components/BottomSheet';
import { Icon, AppIconName } from '../../../components/Icon';
import { useSafeBottomPadding } from '../../../hooks/useScreenPadding';
import { Goal, GoalCategory } from '../../../models/types';
import { formatCurrency, parseAmount } from '../../../utils/currency';
import { formatDate, parseLocalISODate, toLocalISODate } from '../../../utils/date';
import { IconButton }         from '../../../components/AppButton';
import { goalProjection }     from '../../../utils/goalProjection';
import { formatMonthYear }    from '../../../utils/date';

interface GoalPreset {
  key: GoalCategory;
  icon: AppIconName;
  color: string;
}

const GOAL_PRESETS: GoalPreset[] = [
  { key: 'house',       icon: 'home-city',  color: '#2563EB' },
  { key: 'wedding',     icon: 'ring',       color: '#EC4899' },
  { key: 'car',         icon: 'car',        color: '#0891B2' },
  { key: 'travel',      icon: 'plane',      color: '#7C3AED' },
  { key: 'emergency',   icon: 'shield',     color: '#16A34A' },
  { key: 'education',   icon: 'education',  color: '#D97706' },
  { key: 'health',      icon: 'health',     color: '#DC2626' },
  { key: 'electronics', icon: 'laptop',     color: '#6366F1' },
  { key: 'purchase',    icon: 'shopping',   color: '#F97316' },
  { key: 'custom',      icon: 'goal',       color: '#7C3AED' },
];

const COLORS = ['#7C3AED', '#DC2626', '#2563EB', '#16A34A', '#D97706', '#0891B2', '#EC4899', '#6366F1'];

function resolveGoalIcon(goal: Goal): AppIconName {
  const fromStored = goal.icon as AppIconName | undefined;
  if (fromStored && GOAL_PRESETS.some(p => p.icon === fromStored)) return fromStored;
  const preset = GOAL_PRESETS.find(c => c.key === goal.category);
  return preset?.icon ?? 'goal';
}

function finiteAmount(value: number | null | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Largura de barra segura. "NaN%" derruba o layout nativo no Android. */
function progressWidth(current: number, target: number): `${number}%` {
  if (!(target > 0)) return '0%';
  const pct = (current / target) * 100;
  if (!Number.isFinite(pct)) return '0%';
  return `${Math.min(100, Math.max(0, pct))}%`;
}

function safeFormatDate(value: string, style: 'short' | 'medium'): string {
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return '';
  return formatDate(date, style);
}

const GoalCard = memo(function GoalCard({
  goal, onDelete, onDeposit,
}: { goal: Goal; onDelete: (id: number) => void; onDeposit: (goal: Goal) => void }) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography } = useTheme();
  const target = finiteAmount(goal.targetAmount);
  const current = finiteAmount(goal.currentAmount);
  const progress = target > 0 ? (current / target) * 100 : 0;
  const remaining = target - current;
  const iconName = resolveGoalIcon(goal);
  const barWidth = progressWidth(current, target);
  const deadlineLabel = goal.deadline ? safeFormatDate(goal.deadline, 'short') : '';
  const projection = goalProjection({ ...goal, targetAmount: target, currentAmount: current });
  const done = projection.remaining === 0;
  let planText = '';
  let planColor = colors.textSecondary;
  if (done) {
    planText = t('goals.planDone');
    planColor = colors.income;
  } else if (projection.onTrack === false && projection.neededPerMonth != null) {
    planText = t('goals.planBehind', { amount: formatCurrency(projection.neededPerMonth) });
    planColor = colors.warning;
  } else if (projection.eta) {
    planText = t('goals.planEta', { date: formatMonthYear(projection.eta) });
  } else if (projection.neededPerMonth != null) {
    planText = t('goals.planNeeded', { amount: formatCurrency(projection.neededPerMonth) });
  }

  const confirmDelete = () => {
    Alert.alert(
      t('goals.deleteGoalTitle'),
      t('goals.deleteGoalMessage', { title: goal.title }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.delete'), style: 'destructive', onPress: () => onDelete(goal.id) },
      ],
    );
  };

  return (
    <View>
      <TouchableOpacity
        onLongPress={confirmDelete}
        activeOpacity={0.8}
        style={[{
          backgroundColor: colors.card,
          borderRadius:    borderRadius.xl,
          padding:         spacing.base,
          marginBottom:    spacing.sm,
          borderLeftWidth: 4,
          borderLeftColor: goal.color,
          shadowColor:     '#000',
          shadowOffset:    { width: 0, height: 2 },
          shadowOpacity:   0.07,
          shadowRadius:    6,
          elevation:       2,
        }]}
      >
        <View style={styles.goalHeader}>
          <View style={[styles.goalIcon, { backgroundColor: `${goal.color}20` }]}>
            <Icon name={iconName} size={22} color={goal.color} />
          </View>
          <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
            <Text style={[typography.styles.titleSmall, { color: colors.text }]}>{goal.title}</Text>
            {deadlineLabel ? (
              <Text style={[typography.styles.caption, { color: colors.textSecondary }]}>
                {t('goals.deadlineText', { date: deadlineLabel })}
              </Text>
            ) : null}
          </View>
          <Text style={[typography.styles.titleSmall, { color: goal.color }]}>
            {Number.isFinite(progress) ? Math.min(progress, 100).toFixed(0) : '0'}%
          </Text>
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
            width:           barWidth,
            backgroundColor: goal.color || '#7C3AED',
          }]} />
        </View>

        <View style={styles.goalFooter}>
          <Text style={[typography.styles.caption, { color: colors.textSecondary }]}>
            {formatCurrency(current)} {t('goals.of')} {formatCurrency(target)}
          </Text>
          <Text style={[typography.styles.caption, { color: colors.textTertiary }]}>
            {t('goals.remaining', { amount: formatCurrency(Math.max(0, remaining)) })}
          </Text>
        </View>

        <View style={[styles.goalFooter, { marginTop: spacing.sm, alignItems: 'center' }]}>
          <Text style={[typography.styles.caption, { color: planColor, flex: 1, marginRight: spacing.sm }]}>
            {planText}
            {goal.monthlyContribution && !done
              ? `${planText ? ' · ' : ''}${t('goals.perMonth', { amount: formatCurrency(goal.monthlyContribution) })}`
              : ''}
          </Text>
          {!done && (
            <TouchableOpacity
              onPress={() => onDeposit(goal)}
              accessibilityRole="button"
              accessibilityLabel={t('goals.depositA11y', { title: goal.title })}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={[styles.depositBtn, { backgroundColor: `${goal.color}1F`, borderRadius: borderRadius.full }]}
            >
              <Icon name="add" size={14} color={goal.color} />
              <Text style={[typography.styles.labelMedium, { color: goal.color, marginLeft: 4 }]}>{t('goals.deposit')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    </View>
  );
});

export function GoalsScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography } = useTheme();
  const goals             = useGoalStore(s => s.goals);
  const isLoading         = useGoalStore(s => s.isLoading);
  const loadGoals         = useGoalStore(s => s.loadGoals);
  const addGoal           = useGoalStore(s => s.addGoal);
  const deleteGoal        = useGoalStore(s => s.deleteGoal);
  const getTotalProgress  = useGoalStore(s => s.getTotalProgress);
  const [showModal, setShowModal] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [title,    setTitle]    = useState('');
  const [target,   setTarget]   = useState('');
  const [current,  setCurrent]  = useState('');
  const [deadline, setDeadline] = useState('');
  const [category, setCategory] = useState<GoalCategory>('custom');
  const [icon,     setIcon]     = useState<AppIconName>('goal');
  const [color,    setColor]    = useState(COLORS[0]);
  const [monthly,  setMonthly]  = useState('');
  const [depositGoal,   setDepositGoal]   = useState<Goal | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const addProgress = useGoalStore(s => s.addProgress);
  const [saving,   setSaving]   = useState(false);

  useEffect(() => {
    loadGoals().catch(() => {});
  }, [loadGoals]);

  const getDefaultTitle = (key: GoalCategory) =>
    key === 'custom' ? '' : t(`goals.defaultTitles.${key}`);

  const resetForm = () => {
    setTitle(''); setTarget(''); setCurrent(''); setDeadline(''); setMonthly('');
    setCategory('custom'); setIcon('goal'); setColor(COLORS[0]);
    setShowDatePicker(false);
  };

  const selectPreset = (preset: GoalPreset) => {
    setCategory(preset.key);
    setIcon(preset.icon);
    setColor(preset.color);
    const defaultTitle = getDefaultTitle(preset.key);
    const isPresetTitle = GOAL_PRESETS.some(p => {
      const dt = getDefaultTitle(p.key);
      return dt && dt === title.trim();
    });
    if (!title.trim() || isPresetTitle) {
      if (defaultTitle) setTitle(defaultTitle);
    }
  };

  const handleDateChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (selected) {
      setDeadline(toLocalISODate(selected));
    }
  };

  const handleAdd = useCallback(async () => {
    const targetAmt  = parseFloat(target.replace(',', '.'));
    const currentAmt = parseFloat(current.replace(',', '.')) || 0;
    const monthlyAmt = parseFloat(monthly.replace(',', '.')) || 0;

    if (!title.trim() || !targetAmt) {
      Alert.alert(t('common.warning'), t('goals.validationError'));
      return;
    }
    setSaving(true);
    try {
      await addGoal({
        title: title.trim(),
        targetAmount: targetAmt,
        currentAmount: currentAmt,
        deadline: deadline || undefined,
        category,
        icon,
        color,
        monthlyContribution: monthlyAmt > 0 ? monthlyAmt : null,
      });
      setShowModal(false);
      resetForm();
    } catch {
      Alert.alert(t('common.error'), t('goals.createError'));
    } finally {
      setSaving(false);
    }
  }, [title, target, current, deadline, category, icon, color, monthly, addGoal, t]);

  const openDeposit = useCallback((goal: Goal) => {
    setDepositGoal(goal);
    setDepositAmount(goal.monthlyContribution ? goal.monthlyContribution.toFixed(2).replace('.', ',') : '');
  }, []);

  const confirmDeposit = async () => {
    const value = parseAmount(depositAmount);
    if (!depositGoal || !(value > 0)) {
      Alert.alert(t('common.warning'), t('goals.depositInvalid'));
      return;
    }
    await addProgress(depositGoal.id, value);
    setDepositGoal(null);
  };

  const handleDelete = useCallback((id: number) => { deleteGoal(id); }, [deleteGoal]);

  const totalProgress = getTotalProgress();
  const bottomPad = useSafeBottomPadding(24);
  const pickerDate = deadline ? parseLocalISODate(deadline) : new Date();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('goals.title')}
        onBack={() => navigation.goBack()}
        actions={[{
          icon: 'add',
          onPress: () => { resetForm(); setShowModal(true); },
          color: colors.primary,
        }]}
      />

      {goals.length > 0 && (
        <View style={[{
          backgroundColor: colors.card, margin: spacing.base,
          borderRadius: borderRadius.xl, padding: spacing.base,
          shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.07, shadowRadius: 6, elevation: 2,
        }]}>
          <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
            {t('goals.totalProgress')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <View style={[styles.progressTrack, { backgroundColor: colors.surfaceVariant }]}>
                <View style={[styles.progressFill, {
                  width: progressWidth(Number.isFinite(totalProgress) ? totalProgress : 0, 100),
                  backgroundColor: colors.primary,
                }]} />
              </View>
            </View>
            <Text style={[typography.styles.titleSmall, { color: colors.primary }]}>
              {(Number.isFinite(totalProgress) ? totalProgress : 0).toFixed(0)}%
            </Text>
          </View>
        </View>
      )}

      <FlatList
        data={goals}
        keyExtractor={g => String(g.id)}
        contentContainerStyle={{ padding: spacing.base, paddingBottom: bottomPad + 40 }}
        refreshing={isLoading}
        onRefresh={loadGoals}
        ListEmptyComponent={
          <View style={[styles.empty, {
            backgroundColor: colors.surfaceVariant, borderRadius: borderRadius.xl,
            padding: spacing['3xl'], marginTop: spacing['2xl'],
          }]}>
            <Icon name="goal" size={48} color={colors.textTertiary} style={{ alignSelf: 'center' }} />
            <Text style={[typography.styles.titleSmall, { color: colors.text, textAlign: 'center', marginTop: spacing.md }]}>
              {t('goals.noGoals')}
            </Text>
            <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xs }]}>
              {t('goals.noGoalsHint')}
            </Text>
            <TouchableOpacity
              onPress={() => { resetForm(); setShowModal(true); }}
              accessibilityRole="button"
              style={[styles.btn, {
                backgroundColor: colors.primary, borderRadius: borderRadius.full,
                alignSelf: 'center', marginTop: spacing.lg, paddingHorizontal: spacing.xl,
              }]}
            >
              <Text style={[typography.styles.labelLarge, { color: colors.onPrimary, textAlign: 'center' }]}>
                {t('goals.newGoal')}
              </Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <GoalCard goal={item} onDelete={handleDelete} onDeposit={openDeposit} />
        )}
      />

      <BottomSheet
        visible={depositGoal !== null}
        title={t('goals.depositTitle')}
        onClose={() => setDepositGoal(null)}
        footer={
          <>
            <TouchableOpacity
              onPress={() => setDepositGoal(null)}
              style={[styles.btn, { backgroundColor: colors.surfaceVariant, flex: 1, borderRadius: borderRadius.full }]}
            >
              <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, textAlign: 'center' }]}>
                {t('common.cancel')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={confirmDeposit}
              style={[styles.btn, { backgroundColor: colors.primary, flex: 1, borderRadius: borderRadius.full }]}
            >
              <Text style={[typography.styles.labelLarge, { color: colors.onPrimary, textAlign: 'center' }]}>
                {t('goals.deposit')}
              </Text>
            </TouchableOpacity>
          </>
        }
      >
        {depositGoal && (
          <>
            <Text style={[typography.styles.bodyMedium, { color: colors.text, marginBottom: spacing.md }]}>
              {t('goals.depositMessage', { title: depositGoal.title })}
            </Text>
            <TextInput
              value={depositAmount}
              onChangeText={setDepositAmount}
              placeholder={t('goals.valuePlaceholder')}
              placeholderTextColor={colors.placeholder}
              keyboardType="decimal-pad"
              autoFocus
              accessibilityLabel={t('goals.depositTitle')}
              style={[{
                backgroundColor: colors.inputBackground, borderRadius: borderRadius.lg,
                padding: spacing.md, color: colors.inputText,
              }, typography.styles.bodyLarge]}
            />
            <Text style={[typography.styles.caption, { color: colors.textTertiary, marginTop: spacing.sm }]}>
              {t('goals.depositHint')}
            </Text>
          </>
        )}
      </BottomSheet>

      <BottomSheet
        visible={showModal}
        title={t('goals.newGoal')}
        onClose={() => { setShowModal(false); resetForm(); }}
        footer={
          <>
              <TouchableOpacity
                onPress={() => { setShowModal(false); resetForm(); }}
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
          </>
        }
      >
                    <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
          {t('goals.goalType')}
        </Text>
        <View style={[styles.presetGrid, { marginBottom: spacing.lg }]}>
          {GOAL_PRESETS.map(preset => {
            const sel = category === preset.key;
            return (
              <TouchableOpacity
                key={preset.key}
                onPress={() => selectPreset(preset)}
                style={[styles.presetChip, {
                  backgroundColor: sel ? `${preset.color}22` : colors.surfaceVariant,
                  borderColor: sel ? preset.color : 'transparent',
                  borderWidth: sel ? 1.5 : 0,
                  borderRadius: borderRadius.lg,
                }]}
              >
                <Icon name={preset.icon} size={18} color={sel ? preset.color : colors.textSecondary} />
                <Text
                  style={[typography.styles.caption, {
                    color: sel ? preset.color : colors.textSecondary,
                    marginTop: 4,
                    textAlign: 'center',
                  }]}
                  numberOfLines={1}
                >
                  {t(`goals.presets.${preset.key}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {[
          { label: t('goals.goalName'), val: title, setter: setTitle, placeholder: t('goals.goalNamePlaceholder'), numeric: false },
          { label: t('goals.targetAmount'), val: target, setter: setTarget, placeholder: t('goals.valuePlaceholder'), numeric: true },
          { label: t('goals.currentAmount'), val: current, setter: setCurrent, placeholder: t('goals.valuePlaceholder'), numeric: true },
          { label: t('goals.monthlyContribution'), val: monthly, setter: setMonthly, placeholder: t('goals.valuePlaceholder'), numeric: true },
        ].map((f, i) => (
          <View key={i} style={{ marginBottom: spacing.md }}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
              {f.label}
            </Text>
            <TextInput
              value={f.val}
              onChangeText={f.setter}
              placeholder={f.placeholder}
              placeholderTextColor={colors.placeholder}
              keyboardType={f.numeric ? 'decimal-pad' : 'default'}
              style={[{
                backgroundColor: colors.inputBackground, borderRadius: borderRadius.lg,
                padding: spacing.md, color: colors.inputText,
              }, typography.styles.bodyMedium]}
            />
          </View>
        ))}

        <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
          {t('goals.deadline')}
        </Text>
        <TouchableOpacity
          onPress={() => setShowDatePicker(true)}
          style={[styles.dateBtn, {
            backgroundColor: colors.inputBackground,
            borderRadius: borderRadius.lg,
            padding: spacing.md,
            marginBottom: spacing.sm,
          }]}
        >
          <Icon name="calendar" size={20} color={colors.primary} />
          <Text style={[typography.styles.bodyMedium, {
            color: deadline ? colors.inputText : colors.placeholder,
            marginLeft: spacing.sm,
            flex: 1,
          }]}>
            {deadline ? safeFormatDate(deadline, 'medium') : t('goals.deadlinePlaceholder')}
          </Text>
          {deadline ? (
            <TouchableOpacity
              onPress={() => setDeadline('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Icon name="close" size={18} color={colors.textTertiary} />
            </TouchableOpacity>
          ) : null}
        </TouchableOpacity>

        {showDatePicker && (
          <View style={{ marginBottom: spacing.md }}>
            <DateTimePicker
              value={pickerDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              minimumDate={new Date()}
              onChange={handleDateChange}
              locale="pt-BR"
            />
            {Platform.OS === 'ios' && (
              <TouchableOpacity
                onPress={() => setShowDatePicker(false)}
                style={{ alignSelf: 'flex-end', paddingVertical: spacing.sm }}
              >
                <Text style={[typography.styles.labelLarge, { color: colors.primary }]}>
                  {t('goals.confirmDate')}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
          {t('goals.color')}
        </Text>
        <View style={[styles.colorRow, { marginBottom: spacing.lg }]}>
          {COLORS.map(c => (
            <TouchableOpacity
              key={c}
              onPress={() => setColor(c)}
              style={[styles.colorDot, {
                backgroundColor: c,
                borderWidth: color === c ? 3 : 0,
                borderColor: colors.text,
              }]}
            />
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1 },
  goalHeader:  { flexDirection: 'row', alignItems: 'center' },
  depositBtn:  { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4 },
  goalIcon:    { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill:  { height: '100%', borderRadius: 3 },
  goalFooter:  { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  overlay:     { flex: 1, justifyContent: 'flex-end' },
  sheet:       { width: '100%' },
  empty:       { alignItems: 'center' },
  colorRow:    { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  colorDot:    { width: 36, height: 36, borderRadius: 18 },
  btn:         { padding: 12 },
  presetGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip:  { width: '18.5%', minWidth: 64, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  dateBtn:     { flexDirection: 'row', alignItems: 'center' },
});
