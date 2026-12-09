import React, { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, Platform,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../hooks/useTheme';
import { useBillStore } from '../../../store/billStore';
import { useAccountStore } from '../../../store/accountStore';
import { useCategoryStore } from '../../../store/categoryStore';
import { AppHeader } from '../../../components/AppHeader';
import { BottomSheet } from '../../../components/BottomSheet';
import { Icon } from '../../../components/Icon';
import { useSafeBottomPadding } from '../../../hooks/useScreenPadding';
import { RecurringInterval, UpcomingPayment } from '../../../models/types';
import { formatCurrency, parseAmount } from '../../../utils/currency';
import { formatDate, parseLocalISODate, toLocalISODate } from '../../../utils/date';
import { billStatus, BillStatus, daysToDue, openTotalThisMonth } from '../../../utils/bills';
import { resolveCategoryIcon } from '../../../utils/categoryIcon';
import { onColor } from '../../../utils/contrast';

const REPEAT_OPTIONS: Array<{ key: RecurringInterval | 'none'; labelKey: string }> = [
  { key: 'none',    labelKey: 'bills.repeatNone' },
  { key: 'monthly', labelKey: 'bills.repeatMonthly' },
  { key: 'yearly',  labelKey: 'bills.repeatYearly' },
];

/** Contas a pagar: boletos e contas fixas com vencimento, lembrete e "pagar". */
export function BillsScreen({ navigation }: any) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, borderRadius, typography, shadows } = useTheme();
  const bottomPad = useSafeBottomPadding(24);

  const bills      = useBillStore(s => s.bills);
  const loaded     = useBillStore(s => s.loaded);
  const loadBills  = useBillStore(s => s.loadBills);
  const addBill    = useBillStore(s => s.addBill);
  const updateBill = useBillStore(s => s.updateBill);
  const deleteBill = useBillStore(s => s.deleteBill);
  const payBill    = useBillStore(s => s.payBill);
  const accounts   = useAccountStore(s => s.accounts);
  const categories = useCategoryStore(s => s.categories);
  const getCategoryById = useCategoryStore(s => s.getCategoryById);

  useFocusEffect(useCallback(() => { loadBills().catch(() => undefined); }, [loadBills]));

  // ── Formulário ──────────────────────────────────────────────────────────────
  const [formOpen, setFormOpen] = useState(false);
  const [editing,  setEditing]  = useState<UpcomingPayment | null>(null);
  const [title,    setTitle]    = useState('');
  const [amount,   setAmount]   = useState('');
  const [dueDate,  setDueDate]  = useState(toLocalISODate());
  const [repeat,   setRepeat]   = useState<RecurringInterval | 'none'>('monthly');
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [showPicker, setShowPicker] = useState(false);
  const [saving,   setSaving]   = useState(false);

  const openForm = (bill?: UpcomingPayment) => {
    setEditing(bill ?? null);
    setTitle(bill?.title ?? '');
    setAmount(bill ? Math.abs(bill.amount).toFixed(2).replace('.', ',') : '');
    setDueDate(bill?.dueDate ?? toLocalISODate());
    setRepeat(bill ? bill.recurringInterval ?? 'none' : 'monthly');
    setCategoryId(bill?.categoryId);
    setShowPicker(false);
    setFormOpen(true);
  };

  const handleSave = async () => {
    const value = parseAmount(amount);
    if (!title.trim() || !(value > 0)) {
      Alert.alert(t('common.warning'), t('bills.validationError'));
      return;
    }
    setSaving(true);
    try {
      const data = {
        title: title.trim(),
        amount: value,
        dueDate,
        recurringInterval: repeat === 'none' ? undefined : repeat,
        categoryId,
      };
      if (editing) await updateBill(editing.id, { ...data, isPaid: false });
      else await addBill(data);
      setFormOpen(false);
    } catch {
      Alert.alert(t('common.error'), t('bills.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleDateChange = (_e: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowPicker(false);
    if (selected) setDueDate(toLocalISODate(selected));
  };

  // ── Pagar ───────────────────────────────────────────────────────────────────
  const [paying, setPaying] = useState<UpcomingPayment | null>(null);
  const [payAccountId, setPayAccountId] = useState<number | undefined>();
  const payableAccounts = accounts;

  const openPay = (bill: UpcomingPayment) => {
    setPaying(bill);
    setPayAccountId(bill.accountId ?? payableAccounts.find(a => a.type !== 'credit_card')?.id ?? payableAccounts[0]?.id);
  };

  const confirmPay = async () => {
    if (!paying || payAccountId === undefined) return;
    setSaving(true);
    try {
      await payBill(paying.id, payAccountId);
      setPaying(null);
    } catch {
      Alert.alert(t('common.error'), t('bills.payError'));
    } finally {
      setSaving(false);
    }
  };

  const openActions = (bill: UpcomingPayment) => {
    Alert.alert(bill.title, formatCurrency(bill.amount), [
      { text: t('common.edit'), onPress: () => openForm(bill) },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => Alert.alert(t('bills.deleteTitle'), t('bills.deleteMessage', { name: bill.title }), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('common.delete'), style: 'destructive', onPress: () => { void deleteBill(bill.id); } },
        ]),
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  // ── Resumo ──────────────────────────────────────────────────────────────────
  const monthTotal = useMemo(() => openTotalThisMonth(bills), [bills]);
  const overdueCount = useMemo(() => bills.filter(b => billStatus(b) === 'overdue').length, [bills]);

  const statusStyle = (status: BillStatus): { color: string; label: string } => {
    switch (status) {
      case 'overdue': return { color: colors.error,   label: t('bills.statusOverdue') };
      case 'today':   return { color: colors.warning, label: t('bills.statusToday') };
      case 'soon':    return { color: colors.warning, label: '' };
      case 'paid':    return { color: colors.income,  label: t('bills.statusPaid') };
      default:        return { color: colors.textSecondary, label: '' };
    }
  };

  const inputStyle = [{
    backgroundColor: colors.inputBackground, borderRadius: borderRadius.lg,
    padding: spacing.md, color: colors.inputText, marginBottom: spacing.md,
  }, typography.styles.bodyMedium];
  const labelStyle = [typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('bills.title')}
        onBack={() => navigation.goBack()}
        actions={[{ icon: 'add', label: t('bills.new'), color: colors.primary, onPress: () => openForm() }]}
      />

      <FlatList
        data={bills}
        keyExtractor={b => String(b.id)}
        contentContainerStyle={{ padding: spacing.base, paddingBottom: bottomPad + 24 }}
        ListHeaderComponent={bills.length > 0 ? (
          <View style={[{
            backgroundColor: colors.card, borderRadius: borderRadius.xl,
            padding: spacing.base, marginBottom: spacing.base, ...shadows.sm,
          }]}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary }]}>{t('bills.openThisMonth')}</Text>
            <Text style={[typography.styles.headlineSmall, { color: colors.text, marginTop: 2 }]}>{formatCurrency(monthTotal)}</Text>
            {overdueCount > 0 && (
              <Text style={[typography.styles.bodySmall, { color: colors.error, marginTop: spacing.xs }]}>
                {t('bills.overdueCount', { count: overdueCount })}
              </Text>
            )}
          </View>
        ) : null}
        ListEmptyComponent={loaded ? (
          <View style={[styles.empty, {
            backgroundColor: colors.surfaceVariant, borderRadius: borderRadius.xl,
            padding: spacing['2xl'], marginTop: spacing.xl,
          }]}>
            <Icon name="boleto" size={40} color={colors.textTertiary} />
            <Text style={[typography.styles.titleSmall, { color: colors.text, marginTop: spacing.md, textAlign: 'center' }]}>
              {t('bills.emptyTitle')}
            </Text>
            <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: spacing.xs, textAlign: 'center' }]}>
              {t('bills.emptyHint')}
            </Text>
            <TouchableOpacity
              onPress={() => openForm()}
              accessibilityRole="button"
              style={[styles.btn, { backgroundColor: colors.primary, borderRadius: borderRadius.full, marginTop: spacing.lg, paddingHorizontal: spacing.xl }]}
            >
              <Text style={[typography.styles.labelLarge, { color: colors.onPrimary }]}>{t('bills.new')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        renderItem={({ item }) => {
          const status = billStatus(item);
          const st = statusStyle(status);
          const days = daysToDue(item.dueDate);
          const category = item.categoryId ? getCategoryById(item.categoryId) : undefined;
          const tint = category?.color ?? colors.primary;
          const when = status === 'soon' || status === 'later'
            ? t('bills.inDays', { count: days })
            : st.label;
          return (
            <TouchableOpacity
              onPress={() => openActions(item)}
              activeOpacity={0.7}
              accessibilityRole="button"
              style={[styles.row, {
                backgroundColor: colors.card, borderRadius: borderRadius.lg,
                padding: spacing.base, marginBottom: spacing.sm,
                opacity: item.isPaid ? 0.6 : 1,
                borderLeftWidth: 3, borderLeftColor: st.color,
              }]}
            >
              <View style={[styles.icon, { backgroundColor: `${tint}22`, borderRadius: borderRadius.md }]}>
                <Icon name={resolveCategoryIcon(category?.name, 'boleto')} size={20} color={tint} />
              </View>
              <View style={styles.info}>
                <Text style={[typography.styles.titleSmall, { color: colors.text }]} numberOfLines={1}>{item.title}</Text>
                <Text style={[typography.styles.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
                  {formatDate(item.dueDate, 'short')}
                  {item.recurringInterval ? ` · ${t(item.recurringInterval === 'yearly' ? 'bills.repeatYearly' : 'bills.repeatMonthly')}` : ''}
                </Text>
                <Text style={[typography.styles.labelSmall, { color: st.color, marginTop: 2 }]}>{when}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[typography.styles.titleSmall, { color: colors.text }]}>{formatCurrency(item.amount)}</Text>
                {!item.isPaid && (
                  <TouchableOpacity
                    onPress={() => openPay(item)}
                    accessibilityRole="button"
                    accessibilityLabel={t('bills.payAction', { name: item.title })}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    style={[styles.payBtn, { backgroundColor: `${colors.primary}1A`, borderRadius: borderRadius.full, marginTop: spacing.xs }]}
                  >
                    <Icon name="check" size={14} color={colors.primary} />
                    <Text style={[typography.styles.labelMedium, { color: colors.primary, marginLeft: 4 }]}>{t('bills.pay')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Novo / editar */}
      <BottomSheet
        visible={formOpen}
        title={editing ? t('bills.editTitle') : t('bills.new')}
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <TouchableOpacity
              onPress={() => setFormOpen(false)}
              style={[styles.btn, { backgroundColor: colors.surfaceVariant, flex: 1, borderRadius: borderRadius.full }]}
            >
              <Text style={[typography.styles.labelLarge, { color: colors.textSecondary }]}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleSave}
              disabled={saving}
              style={[styles.btn, { backgroundColor: colors.primary, flex: 1, borderRadius: borderRadius.full }]}
            >
              <Text style={[typography.styles.labelLarge, { color: colors.onPrimary }]}>{saving ? '...' : t('common.save')}</Text>
            </TouchableOpacity>
          </>
        }
      >
        <Text style={labelStyle}>{t('bills.name')}</Text>
        <TextInput value={title} onChangeText={setTitle} placeholder={t('bills.namePlaceholder')}
          placeholderTextColor={colors.placeholder} style={inputStyle} accessibilityLabel={t('bills.name')} />

        <Text style={labelStyle}>{t('bills.amount')}</Text>
        <TextInput value={amount} onChangeText={setAmount} placeholder={t('common.amountPlaceholder')}
          placeholderTextColor={colors.placeholder} keyboardType="decimal-pad" style={inputStyle}
          accessibilityLabel={t('bills.amount')} />

        <Text style={labelStyle}>{t('bills.dueDate')}</Text>
        <TouchableOpacity
          onPress={() => setShowPicker(true)}
          accessibilityRole="button"
          style={[styles.dateBtn, { backgroundColor: colors.inputBackground, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.md }]}
        >
          <Icon name="calendar" size={20} color={colors.primary} />
          <Text style={[typography.styles.bodyMedium, { color: colors.inputText, marginLeft: spacing.sm }]}>
            {formatDate(dueDate, 'medium')}
          </Text>
        </TouchableOpacity>
        {showPicker && (
          <DateTimePicker
            value={parseLocalISODate(dueDate)}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={handleDateChange}
            locale={i18n.language}
          />
        )}

        <Text style={labelStyle}>{t('bills.repeat')}</Text>
        <View style={[styles.chips, { marginBottom: spacing.md }]}>
          {REPEAT_OPTIONS.map(opt => {
            const sel = repeat === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                onPress={() => setRepeat(opt.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: sel }}
                style={[styles.chip, { backgroundColor: sel ? colors.primary : colors.surfaceVariant, borderRadius: borderRadius.full }]}
              >
                <Text style={[typography.styles.labelMedium, { color: sel ? colors.onPrimary : colors.textSecondary }]}>{t(opt.labelKey)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={labelStyle}>{t('bills.category')}</Text>
        <View style={[styles.chips, { marginBottom: spacing.md }]}>
          {categories.filter(c => c.id > 0).map(cat => {
            const sel = categoryId === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setCategoryId(sel ? undefined : cat.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: sel }}
                style={[styles.chip, { backgroundColor: sel ? cat.color : colors.surfaceVariant, borderRadius: borderRadius.full }]}
              >
                <Text style={[typography.styles.labelSmall, { color: sel ? onColor(cat.color) : colors.textSecondary }]}>{cat.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </BottomSheet>

      {/* Pagar */}
      <BottomSheet
        visible={paying !== null}
        title={t('bills.payTitle')}
        onClose={() => setPaying(null)}
        footer={
          <>
            <TouchableOpacity
              onPress={() => setPaying(null)}
              style={[styles.btn, { backgroundColor: colors.surfaceVariant, flex: 1, borderRadius: borderRadius.full }]}
            >
              <Text style={[typography.styles.labelLarge, { color: colors.textSecondary }]}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={confirmPay}
              disabled={saving || payAccountId === undefined}
              style={[styles.btn, { backgroundColor: colors.primary, flex: 1, borderRadius: borderRadius.full }]}
            >
              <Text style={[typography.styles.labelLarge, { color: colors.onPrimary }]}>{saving ? '...' : t('bills.confirmPay')}</Text>
            </TouchableOpacity>
          </>
        }
      >
        {paying && (
          <>
            <Text style={[typography.styles.bodyMedium, { color: colors.text, marginBottom: spacing.md }]}>
              {t('bills.payMessage', { name: paying.title, amount: formatCurrency(paying.amount) })}
            </Text>
            <Text style={labelStyle}>{t('bills.payFrom')}</Text>
            {payableAccounts.length === 0 ? (
              <Text style={[typography.styles.bodySmall, { color: colors.textSecondary }]}>{t('bills.noAccounts')}</Text>
            ) : (
              <View style={styles.chips}>
                {payableAccounts.map(acc => {
                  const sel = payAccountId === acc.id;
                  return (
                    <TouchableOpacity
                      key={acc.id}
                      onPress={() => setPayAccountId(acc.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: sel }}
                      style={[styles.chip, { backgroundColor: sel ? acc.color : colors.surfaceVariant, borderRadius: borderRadius.full }]}
                    >
                      <Text style={[typography.styles.labelMedium, { color: sel ? onColor(acc.color) : colors.textSecondary }]}>{acc.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            <Text style={[typography.styles.caption, { color: colors.textTertiary, marginTop: spacing.md }]}>
              {paying.recurringInterval ? t('bills.payHintRecurring') : t('bills.payHintOnce')}
            </Text>
          </>
        )}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  empty:     { alignItems: 'center' },
  row:       { flexDirection: 'row', alignItems: 'center' },
  icon:      { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  info:      { flex: 1, marginRight: 8, minWidth: 0 },
  payBtn:    { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4 },
  btn:       { paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  dateBtn:   { flexDirection: 'row', alignItems: 'center' },
  chips:     { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip:      { paddingHorizontal: 12, paddingVertical: 8 },
});
