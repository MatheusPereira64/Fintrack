import React, { useState, useCallback, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Platform, Switch, Alert, KeyboardAvoidingView, StatusBar,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { CloseButton } from '../../../components/CloseButton';
import { AppButton } from '../../../components/AppButton';
import { Icon, AppIconName } from '../../../components/Icon';
import { useSafeBottomPadding } from '../../../hooks/useScreenPadding';
import { useTheme }             from '../../../hooks/useTheme';
import { useTransactionStore }  from '../../../store/transactionStore';
import { useAccountStore }      from '../../../store/accountStore';
import { useCategoryStore }     from '../../../store/categoryStore';
import { Transaction, TransactionType } from '../../../models/types';
import { formatDate, parseLocalISODate, toLocalISODate } from '../../../utils/date';
import { onColor } from '../../../utils/contrast';
import { TransactionRepository } from '../../../database/repositories/TransactionRepository';

const TYPES: Array<{ key: TransactionType; labelKey: string; icon: AppIconName }> = [
  { key: 'expense', labelKey: 'addTransaction.expense', icon: 'expense' },
  { key: 'income',  labelKey: 'addTransaction.income',  icon: 'income' },
  { key: 'transfer', labelKey: 'addTransaction.transfer', icon: 'transfer' },
];

interface Props {
  navigation: any;
  route:      { params?: { editTransaction?: Transaction } };
}

export function AddTransactionScreen({ navigation, route }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, borderRadius, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = useSafeBottomPadding(40);
  const existing = route.params?.editTransaction;

  const addTransaction    = useTransactionStore(s => s.addTransaction);
  const addTransfer       = useTransactionStore(s => s.addTransfer);
  const refreshSummary    = useTransactionStore(s => s.refreshSummary);
  const updateTransaction = useTransactionStore(s => s.updateTransaction);
  const accounts          = useAccountStore(s => s.accounts);
  const loadAccounts      = useAccountStore(s => s.loadAccounts);
  const categories        = useCategoryStore(s => s.categories);

  // Ajuste de saldo é editado como receita/despesa pelo sinal, mas continua sendo ajuste.
  const isAdjustment = existing?.type === 'adjustment';
  const [type,        setType]        = useState<TransactionType>(
    isAdjustment ? (existing!.amount < 0 ? 'expense' : 'income') : existing?.type ?? 'expense',
  );
  const [amount,      setAmount]      = useState(existing ? Math.abs(existing.amount).toFixed(2).replace('.', ',') : '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [accountId,   setAccountId]   = useState<number | undefined>(existing?.accountId ?? accounts[0]?.id);
  const [categoryId,  setCategoryId]  = useState<number | undefined>(existing?.categoryId);
  const [date, setDate] = useState(existing?.date.slice(0, 10) ?? toLocalISODate());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isRecurring, setIsRecurring] = useState(existing?.isRecurring ?? false);
  const [installmentCurrent, setInstallmentCurrent] = useState(
    existing?.installmentCurrent != null ? String(existing.installmentCurrent) : '',
  );
  const [installmentTotal, setInstallmentTotal] = useState(
    existing?.installmentTotal != null ? String(existing.installmentTotal) : '',
  );
  const [isSaving,    setIsSaving]    = useState(false);
  const [toAccountId, setToAccountId] = useState<number | undefined>(
    accounts.find(a => a.id !== (existing?.accountId ?? accounts[0]?.id))?.id,
  );
  const isTransfer = type === 'transfer';
  // Transferências não são editadas (os dois lados precisam ficar iguais): só apagadas.
  const typeOptions = existing ? TYPES.filter(o => o.key !== 'transfer') : TYPES;
  const typeColor = (key: TransactionType) =>
    key === 'income' ? colors.income : key === 'transfer' ? colors.primary : colors.expense;

  const selectedAccount = useMemo(
    () => accounts.find(a => a.id === accountId),
    [accounts, accountId],
  );
  const showInstallments = selectedAccount?.type === 'credit_card' && type !== 'transfer';

  const parsedAmount = useMemo(() => {
    const cleaned = amount.replace(/[^\d,]/g, '').replace(',', '.');
    return parseFloat(cleaned) || 0;
  }, [amount]);

  const isValid = isTransfer
    ? parsedAmount > 0 && accountId !== undefined && toAccountId !== undefined && toAccountId !== accountId
    : parsedAmount > 0 && description.trim().length > 0 && accountId !== undefined;

  const handleDateChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (selected) setDate(toLocalISODate(selected));
  };

  /** Depois de escolher a categoria, oferece aplicá-la às transações iguais ainda sem categoria. */
  const offerApplyToSimilar = useCallback(async (catId: number) => {
    const similar = await TransactionRepository.findUncategorizedLike(description.trim(), existing?.id).catch(() => []);
    if (similar.length === 0) return;
    const categoryName = categories.find(c => c.id === catId)?.name ?? '';
    Alert.alert(
      t('addTransaction.applyRuleTitle'),
      t('addTransaction.applyRuleMessage', { count: similar.length, description: description.trim(), category: categoryName }),
      [
        { text: t('addTransaction.applyRuleSkip'), style: 'cancel' },
        {
          text: t('addTransaction.applyRuleConfirm'),
          onPress: async () => {
            for (const tx of similar) await updateTransaction(tx.id, { categoryId: catId });
          },
        },
      ],
    );
  }, [categories, description, existing?.id, t, updateTransaction]);

  const handleSave = useCallback(async () => {
    if (!isValid) {
      Alert.alert(t('common.warning'), t('addTransaction.validationError'));
      return;
    }
    setIsSaving(true);
    if (isTransfer) {
      try {
        await addTransfer({
          fromAccountId: accountId!,
          toAccountId:   toAccountId!,
          amount:        parsedAmount,
          date,
          description:   description.trim() || t('addTransaction.transferDefault'),
        });
        await Promise.all([loadAccounts(), refreshSummary()]);
        navigation.goBack();
      } catch {
        Alert.alert(t('common.error'), t('addTransaction.saveError'));
      } finally {
        setIsSaving(false);
      }
      return;
    }
    try {
      const finalAmount = type === 'expense' ? -parsedAmount : parsedAmount;
      let instCurrent: number | null = null;
      let instTotal: number | null = null;
      if (showInstallments) {
        const c = parseInt(installmentCurrent, 10);
        const tot = parseInt(installmentTotal, 10);
        if (Number.isInteger(c) && Number.isInteger(tot) && c >= 1 && tot >= 2 && c <= tot) {
          instCurrent = c;
          instTotal = tot;
        } else if (installmentCurrent.trim() || installmentTotal.trim()) {
          Alert.alert(t('common.warning'), t('addTransaction.installmentInvalid'));
          setIsSaving(false);
          return;
        }
      }

      if (existing) {
        await updateTransaction(existing.id, {
          accountId,
          amount: finalAmount, description: description.trim(),
          categoryId, date, type: isAdjustment ? 'adjustment' : type, isRecurring,
          installmentCurrent: showInstallments ? instCurrent : null,
          installmentTotal: showInstallments ? instTotal : null,
        });
      } else {
        await addTransaction({
          accountId:   accountId!,
          categoryId,
          amount:      finalAmount,
          description: description.trim(),
          type,
          date,
          isRecurring,
          installmentCurrent: showInstallments ? instCurrent : undefined,
          installmentTotal: showInstallments ? instTotal : undefined,
        });
      }
      // Saldos das contas mudam ao lançar, editar valor ou trocar de conta.
      await loadAccounts();
      navigation.goBack();
      if (categoryId != null && !isAdjustment) offerApplyToSimilar(categoryId);
    } catch {
      Alert.alert(t('common.error'), t('addTransaction.saveError'));
    } finally {
      setIsSaving(false);
    }
  }, [
    existing, isValid, parsedAmount, type, description, categoryId, date, accountId,
    isRecurring, showInstallments, installmentCurrent, installmentTotal,
    addTransaction, updateTransaction, loadAccounts, navigation, t, isAdjustment, offerApplyToSimilar,
    isTransfer, addTransfer, toAccountId, refreshSummary,
  ]);

  const filteredCategories = useMemo(() =>
    categories.filter(c => c.id > 0),
    [categories],
  );

  const renderAccountChips = (
    selectedId: number | undefined,
    onSelect: (id: number) => void,
    excludeId?: number,
  ) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ marginBottom: accounts.length > 0 ? spacing.xl : 0 }}
    >
      {accounts.filter(acc => acc.id !== excludeId).map(acc => {
        const selected = selectedId === acc.id;
        return (
          <TouchableOpacity
            key={acc.id}
            onPress={() => onSelect(acc.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[{
              backgroundColor: selected ? acc.color : colors.card,
              borderRadius: borderRadius.lg,
              padding: spacing.md,
              marginRight: spacing.sm,
              alignItems: 'center',
              minWidth: 100,
              borderWidth: 2,
              borderColor: selected ? acc.color : colors.borderLight,
            }]}
          >
            <Icon name="bank" size={18} color={selected ? onColor(acc.color) : colors.textSecondary} />
            <Text style={[typography.styles.labelSmall, {
              color: selected ? onColor(acc.color) : colors.text,
              marginTop: 4, textAlign: 'center',
            }]} numberOfLines={1}>
              {acc.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior="padding"
    >
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* AppHeader não usado aqui pois temos StatusBar personalizada */}
        <StatusBar barStyle={colors.text === '#111827' ? 'dark-content' : 'light-content'} />

        {/* Header */}
        <View style={[styles.header, {
          backgroundColor: colors.header,
          paddingTop: Math.max(insets.top, 20),
          paddingHorizontal: spacing.base,
          paddingBottom: spacing.base,
          borderBottomWidth: 1,
          borderBottomColor: colors.borderLight,
          flexDirection: 'row', alignItems: 'center',
        }]}>
          <CloseButton onPress={() => navigation.goBack()} style={{ marginRight: spacing.sm }} />
          <Text accessibilityRole="header" numberOfLines={1} style={[typography.styles.titleLarge, { color: colors.text, flex: 1, marginRight: spacing.sm }]}>
            {existing ? t('addTransaction.editTitle') : t('addTransaction.newTitle')}
          </Text>
          <TouchableOpacity
            onPress={handleSave}
            disabled={isSaving}
            accessibilityRole="button"
            accessibilityState={{ disabled: isSaving, busy: isSaving }}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            style={[{
              backgroundColor: isValid ? colors.primary : colors.surfaceVariant,
              borderRadius: borderRadius.full,
              paddingHorizontal: spacing.base,
              paddingVertical: spacing.sm,
            }]}
          >
            <Text style={[typography.styles.labelLarge, { color: isValid ? colors.onPrimary : colors.textTertiary }]}>
              {isSaving ? '...' : t('common.save')}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: spacing.base, paddingBottom: bottomPad }}
        >
          {/* Tipo */}
          <Animated.View entering={FadeInDown.delay(50)}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
              {t('addTransaction.type')}
            </Text>
            <View style={[styles.typeRow, { marginBottom: spacing.xl }]}>
              {typeOptions.map(typeOpt => {
                const selected = type === typeOpt.key;
                const tint = typeColor(typeOpt.key);
                return (
                  <TouchableOpacity
                    key={typeOpt.key}
                    onPress={() => setType(typeOpt.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.typeBtn, {
                      backgroundColor: selected ? `${tint}20` : colors.card,
                      borderRadius: borderRadius.lg,
                      borderWidth: 2,
                      borderColor: selected ? tint : colors.borderLight,
                    }]}
                  >
                    <Icon name={typeOpt.icon} size={24} color={selected ? tint : colors.textSecondary} />
                    <Text numberOfLines={1} style={[typography.styles.titleSmall, { color: selected ? tint : colors.textSecondary }]}>
                      {t(typeOpt.labelKey)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Animated.View>

          {/* Valor */}
          <Animated.View entering={FadeInDown.delay(100)}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
              {t('addTransaction.amountLabel')}
            </Text>
            <View style={[styles.inputWrap, {
              backgroundColor: colors.inputBackground,
              borderRadius: borderRadius.lg,
              marginBottom: spacing.xl,
              borderWidth: 1,
              borderColor: parsedAmount > 0 ? typeColor(type) : colors.border,
            }]}>
              <Text style={[typography.styles.headlineSmall, { color: colors.textTertiary, paddingLeft: spacing.md }]}>R$</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder={t('common.amountPlaceholder')}
                placeholderTextColor={colors.placeholder}
                accessibilityLabel={t('addTransaction.amountLabel')}
                style={[typography.styles.headlineSmall, {
                  color: colors.inputText, flex: 1, padding: spacing.md,
                }]}
              />
            </View>
          </Animated.View>

          {/* Descrição */}
          <Animated.View entering={FadeInDown.delay(150)}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
              {t('addTransaction.description')}
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder={isTransfer ? t('addTransaction.transferDefault') : t('addTransaction.descriptionPlaceholder')}
              placeholderTextColor={colors.placeholder}
              accessibilityLabel={t('addTransaction.description')}
              style={[{
                backgroundColor: colors.inputBackground,
                borderRadius: borderRadius.lg,
                padding: spacing.md,
                color: colors.inputText,
                marginBottom: spacing.xl,
                borderWidth: 1,
                borderColor: description.trim() || isTransfer ? colors.primary : colors.border,
              }, typography.styles.bodyLarge]}
            />
          </Animated.View>

          {/* Data */}
          <Animated.View entering={FadeInDown.delay(175)}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
              {t('addTransaction.date')}
            </Text>
            <TouchableOpacity
              onPress={() => setShowDatePicker(true)}
              accessibilityRole="button"
              accessibilityLabel={`${t('addTransaction.date')}: ${formatDate(parseLocalISODate(date), 'medium')}`}
              style={[styles.dateBtn, {
                backgroundColor: colors.inputBackground,
                borderRadius: borderRadius.lg,
                padding: spacing.md,
                marginBottom: showDatePicker ? spacing.sm : spacing.xl,
                borderWidth: 1,
                borderColor: colors.border,
              }]}
            >
              <Icon name="calendar" size={20} color={colors.primary} />
              <Text style={[typography.styles.bodyLarge, { color: colors.inputText, marginLeft: spacing.sm, flex: 1 }]}>
                {formatDate(parseLocalISODate(date), 'medium')}
              </Text>
            </TouchableOpacity>
            {showDatePicker && (
              <View style={{ marginBottom: spacing.xl }}>
                <DateTimePicker
                  value={parseLocalISODate(date)}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'inline' : 'default'}
                  onChange={handleDateChange}
                  locale={i18n.language}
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
          </Animated.View>

          {/* Conta */}
          <Animated.View entering={FadeInDown.delay(200)}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
              {isTransfer ? t('addTransaction.fromAccount') : t('addTransaction.account')}
            </Text>
            {accounts.length === 0 && (
              <View style={{
                backgroundColor: colors.surfaceVariant,
                borderRadius: borderRadius.lg,
                padding: spacing.base,
                marginBottom: spacing.xl,
              }}>
                <Text style={[typography.styles.titleSmall, { color: colors.text }]}>
                  {t('addTransaction.noAccountsTitle')}
                </Text>
                <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: 2 }]}>
                  {t('addTransaction.noAccountsHint')}
                </Text>
                <AppButton
                  label={t('addTransaction.goToAccounts')}
                  icon="bank"
                  size="sm"
                  onPress={() => navigation.getParent()?.navigate('Accounts')}
                  style={{ marginTop: spacing.sm }}
                />
              </View>
            )}
            {renderAccountChips(accountId, id => {
              setAccountId(id);
              // Origem e destino não podem ser a mesma conta: troca o destino para outra.
              if (id === toAccountId) setToAccountId(accounts.find(a => a.id !== id)?.id);
            })}
            {isTransfer && accounts.length > 0 && (
              <>
                <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
                  {t('addTransaction.toAccount')}
                </Text>
                {renderAccountChips(toAccountId, setToAccountId, accountId)}
                <Text style={[typography.styles.caption, { color: colors.textTertiary, marginTop: -spacing.md, marginBottom: spacing.xl }]}>
                  {t('addTransaction.transferHint')}
                </Text>
              </>
            )}
          </Animated.View>

          {!isTransfer && (<>
          {/* Categoria */}
          <Animated.View entering={FadeInDown.delay(250)}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
              {t('addTransaction.category')}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ marginBottom: spacing.xl }}
            >
              <TouchableOpacity
                onPress={() => setCategoryId(undefined)}
                style={[styles.catChip, {
                  backgroundColor: !categoryId ? colors.primary : colors.surfaceVariant,
                  borderRadius: borderRadius.full,
                  marginRight: spacing.sm,
                }]}
              >
                <Text style={[typography.styles.labelMedium, { color: !categoryId ? colors.onPrimary : colors.textSecondary }]}>
                  {t('addTransaction.none')}
                </Text>
              </TouchableOpacity>
              {filteredCategories.map(cat => (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => setCategoryId(cat.id)}
                  style={[styles.catChip, {
                    backgroundColor: categoryId === cat.id ? cat.color : colors.surfaceVariant,
                    borderRadius: borderRadius.full,
                    marginRight: spacing.sm,
                  }]}
                >
                  <Text style={{ fontSize: 14 }}>{cat.icon ?? '📦'}</Text>
                  <Text style={[typography.styles.labelSmall, {
                    color: categoryId === cat.id ? onColor(cat.color) : colors.textSecondary,
                    marginLeft: 4,
                  }]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Animated.View>

          {/* Recorrente */}
          <Animated.View entering={FadeInDown.delay(300)}>
            <View style={[styles.recurringRow, {
              backgroundColor: colors.card,
              borderRadius: borderRadius.lg,
              padding: spacing.base,
              borderWidth: 1,
              borderColor: isRecurring ? colors.primary : colors.borderLight,
              marginBottom: showInstallments ? spacing.xl : 0,
            }]}>
              <View style={{ flex: 1, marginRight: spacing.md }}>
                <Text style={[typography.styles.bodyLarge, { color: colors.text }]}>
                  {t('addTransaction.repeatMonthly')}
                </Text>
                <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: 2 }]}>
                  {t('addTransaction.repeatHint')}
                </Text>
              </View>
              <Switch
                value={isRecurring}
                onValueChange={setIsRecurring}
                trackColor={{ false: colors.borderLight, true: `${colors.primary}60` }}
                thumbColor={isRecurring ? colors.primary : colors.border}
              />
            </View>
          </Animated.View>

          {showInstallments && (
            <Animated.View entering={FadeInDown.delay(350)}>
              <Text style={[typography.styles.labelLarge, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
                {t('addTransaction.installments')}
              </Text>
              <Text style={[typography.styles.caption, {
                color: colors.textTertiary,
                marginBottom: spacing.sm,
              }]}>
                {t('addTransaction.installmentsHint')}
              </Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                <TextInput
                  value={installmentCurrent}
                  onChangeText={v => setInstallmentCurrent(v.replace(/[^\d]/g, '').slice(0, 2))}
                  placeholder={t('addTransaction.installmentCurrent')}
                  placeholderTextColor={colors.placeholder}
                  keyboardType="number-pad"
                  style={[{
                    flex: 1,
                    backgroundColor: colors.inputBackground,
                    borderRadius: borderRadius.lg,
                    padding: spacing.md,
                    color: colors.inputText,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }, typography.styles.bodyLarge]}
                />
                <Text style={[typography.styles.bodyLarge, { color: colors.textSecondary }]}>
                  {t('addTransaction.installmentOf')}
                </Text>
                <TextInput
                  value={installmentTotal}
                  onChangeText={v => setInstallmentTotal(v.replace(/[^\d]/g, '').slice(0, 2))}
                  placeholder={t('addTransaction.installmentTotal')}
                  placeholderTextColor={colors.placeholder}
                  keyboardType="number-pad"
                  style={[{
                    flex: 1,
                    backgroundColor: colors.inputBackground,
                    borderRadius: borderRadius.lg,
                    padding: spacing.md,
                    color: colors.inputText,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }, typography.styles.bodyLarge]}
                />
              </View>
            </Animated.View>
          )}
          </>)}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1 },
  header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  typeRow:      { flexDirection: 'row', gap: 12 },
  typeBtn:      { flex: 1, alignItems: 'center', paddingVertical: 16, gap: 8 },
  inputWrap:    { flexDirection: 'row', alignItems: 'center' },
  catChip:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  dateBtn:      { flexDirection: 'row', alignItems: 'center' },
  recurringRow: { flexDirection: 'row', alignItems: 'center' },
  recurringCheck: { width: 20, height: 20, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
});
