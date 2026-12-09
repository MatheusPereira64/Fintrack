import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../hooks/useTheme';
import { useTransactionStore } from '../../../store/transactionStore';
import { useCategoryStore }    from '../../../store/categoryStore';
import { useAccountStore }     from '../../../store/accountStore';
import { TransactionRepository } from '../../../database/repositories/TransactionRepository';
import { formatCurrency }      from '../../../utils/currency';
import { formatDate } from '../../../utils/date';
import { resolveCategoryIcon } from '../../../utils/categoryIcon';
import { AppHeader } from '../../../components/AppHeader';
import { Icon, AppIconName } from '../../../components/Icon';
import { useSafeBottomPadding } from '../../../hooks/useScreenPadding';
import { Transaction } from '../../../models/types';

export function TransactionDetailScreen({ route, navigation }: any) {
  const { transactionId } = route.params;
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, shadows, typography } = useTheme();
  const bottomPad = useSafeBottomPadding(24);

  const transactions      = useTransactionStore(s => s.transactions);
  const deleteTransaction = useTransactionStore(s => s.deleteTransaction);
  const getCategoryById = useCategoryStore(s => s.getCategoryById);
  const accounts        = useAccountStore(s => s.accounts);

  // A transação pode ser de outro mês (aberta pela busca no histórico):
  // nesse caso ela não está no store e é lida direto do banco.
  const fromStore = transactions.find(tx => tx.id === transactionId);
  const [loaded, setLoaded] = useState<Transaction | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    TransactionRepository.findById(transactionId)
      .then(tx => { if (active) setLoaded(tx); })
      .catch(() => { if (active) setLoaded(null); });
    return () => { active = false; };
    // Recarrega quando o store muda, para refletir uma edição feita a partir daqui.
  }, [transactionId, transactions]);

  const transaction = fromStore ?? loaded ?? undefined;

  // Na transferência, a outra ponta diz de onde veio ou para onde foi o dinheiro.
  const [peerAccountId, setPeerAccountId] = useState<number | undefined>();
  const peerId = transaction?.transferPeerId ?? undefined;
  useEffect(() => {
    if (!peerId) { setPeerAccountId(undefined); return; }
    let active = true;
    TransactionRepository.findById(peerId)
      .then(peer => { if (active) setPeerAccountId(peer?.accountId); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [peerId]);
  const category    = transaction?.categoryId ? getCategoryById(transaction.categoryId) : undefined;
  const account     = transaction ? accounts.find(a => a.id === transaction.accountId) : undefined;

  if (!transaction) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <AppHeader title={t('transactionDetail.title')} onBack={() => navigation.goBack()} />
        <View style={styles.notFound}>
          {loaded === undefined ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text style={[typography.styles.titleSmall, { color: colors.textSecondary }]}>
              {t('transactionDetail.notFound')}
            </Text>
          )}
        </View>
      </View>
    );
  }

  const isAdjustment = transaction.type === 'adjustment';
  const isTransfer   = transaction.type === 'transfer';
  const isNeutralTx  = isAdjustment || isTransfer;
  const isIncome     = transaction.amount > 0;
  const amountColor  = isNeutralTx ? colors.text : isIncome ? colors.income : colors.expense;
  const heroBg       = isNeutralTx ? colors.surfaceVariant
    : isIncome ? colors.incomeBackground : colors.expenseBackground;
  const heroIcon: AppIconName = isAdjustment ? 'refresh'
    : isTransfer ? 'transfer'
    : resolveCategoryIcon(category?.name ?? category?.icon, isIncome ? 'income' : 'expense');
  const heroColor = isNeutralTx ? colors.textSecondary : category?.color ?? amountColor;

  const typeLabel = isAdjustment ? t('transactionDetail.adjustment')
    : isTransfer ? t('transactionDetail.transfer')
    : isIncome ? t('transactionDetail.income') : t('transactionDetail.expense');
  const peerAccount = peerAccountId != null ? accounts.find(a => a.id === peerAccountId) : undefined;
  const fromAccount = isIncome ? peerAccount : account;
  const toAccount   = isIncome ? account : peerAccount;

  const handleDelete = () => {
    Alert.alert(
      t('transactionDetail.deleteTitle'),
      isTransfer ? t('transactionDetail.deleteTransferMessage') : t('transactionDetail.deleteMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            await deleteTransaction(transaction.id);
            navigation.goBack();
          },
        },
      ],
    );
  };

  const DetailRow = ({ label, value, valueColor, last }: {
    label: string; value: string; valueColor?: string; last?: boolean;
  }) => (
    <View style={[styles.row, {
      borderBottomColor: colors.divider,
      borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
      paddingVertical: spacing.md,
    }]}>
      <Text style={[typography.styles.bodyMedium, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[typography.styles.bodyMedium, { color: valueColor ?? colors.text, textAlign: 'right', flex: 1, marginLeft: spacing.base }]}>
        {value}
      </Text>
    </View>
  );

  const hasInstallment = transaction.installmentCurrent != null && transaction.installmentTotal != null;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('transactionDetail.title')}
        onBack={() => navigation.goBack()}
        actions={[
          // Transferência não é editada (os dois lados precisam bater): apaga e lança de novo.
          ...(isTransfer ? [] : [{
            icon: 'edit' as const,
            label: t('common.edit'),
            color: colors.primary,
            onPress: () => navigation.navigate('AddTransaction', { editTransaction: transaction }),
          }]),
          { icon: 'delete', label: t('common.delete'), color: colors.error, onPress: handleDelete },
        ]}
      />

      <ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: bottomPad + 40 }}>
        {/* Card principal */}
        <View style={[styles.mainCard, {
          backgroundColor: heroBg,
          borderRadius: borderRadius['2xl'],
          padding: spacing.xl,
          marginBottom: spacing.xl,
        }]}>
          <View style={[styles.heroIcon, { backgroundColor: `${heroColor}26`, borderRadius: borderRadius.xl }]}>
            <Icon name={heroIcon} size={32} color={heroColor} />
          </View>
          <Text style={[typography.styles.headlineMedium, { color: amountColor, marginTop: spacing.md }]}>
            {isIncome ? '+' : ''}{formatCurrency(transaction.amount)}
          </Text>
          <Text style={[typography.styles.titleSmall, { color: colors.text, marginTop: spacing.xs, textAlign: 'center' }]}>
            {transaction.description}
          </Text>
          {transaction.sourceNotification && (
            <View style={[styles.autoBadge, {
              backgroundColor: `${colors.primary}22`,
              borderRadius: borderRadius.full,
              paddingHorizontal: spacing.md,
              paddingVertical: 4,
              marginTop: spacing.sm,
            }]}>
              <Icon name="auto" size={14} color={colors.primary} />
              <Text style={[typography.styles.labelMedium, { color: colors.primary, marginLeft: 6 }]}>
                {t('transactionDetail.autoRegistered')}
              </Text>
            </View>
          )}
          {isNeutralTx && (
            <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: spacing.sm, textAlign: 'center' }]}>
              {isTransfer ? t('transactionDetail.transferHint') : t('transactionDetail.adjustmentHint')}
            </Text>
          )}
        </View>

        {/* Detalhes */}
        <View style={[{
          backgroundColor: colors.card,
          borderRadius: borderRadius.xl,
          paddingHorizontal: spacing.base,
          ...shadows.sm,
        }]}>
          <DetailRow label={t('transactionDetail.type')} value={typeLabel} />
          {!isNeutralTx && (
            <DetailRow
              label={t('transactionDetail.category')}
              value={category ? category.name : t('transactionDetail.noCategory')}
            />
          )}
          {isTransfer ? (
            <>
              <DetailRow label={t('transactionDetail.fromAccount')} value={fromAccount?.name ?? t('transactionDetail.unknownAccount')} />
              <DetailRow label={t('transactionDetail.toAccount')} value={toAccount?.name ?? t('transactionDetail.unknownAccount')} />
            </>
          ) : (
            <DetailRow
              label={t('transactionDetail.account')}
              value={account?.name ?? t('transactionDetail.unknownAccount')}
            />
          )}
          <DetailRow label={t('transactionDetail.date')} value={formatDate(transaction.date, 'long')} />
          <DetailRow label={t('transactionDetail.bank')} value={transaction.bankName ?? '—'} />
          <DetailRow
            label={t('transactionDetail.recurring')}
            value={transaction.isRecurring ? t('common.yes') : t('common.no')}
            last={!hasInstallment && !transaction.sourceNotification}
          />
          {hasInstallment && (
            <DetailRow
              label={t('transactionDetail.installment')}
              value={t('transactionDetail.installmentOf', {
                current: transaction.installmentCurrent,
                total: transaction.installmentTotal,
              })}
              last={!transaction.sourceNotification}
            />
          )}
          {transaction.sourceNotification && (
            <View style={{ paddingVertical: spacing.md }}>
              <Text style={[typography.styles.bodySmall, { color: colors.textSecondary }]}>
                {t('transactionDetail.originalNotification')}
              </Text>
              <Text style={[typography.styles.bodySmall, { color: colors.textTertiary, marginTop: 4 }]}>
                {transaction.sourceNotification}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  notFound:  { flex: 1, justifyContent: 'center', alignItems: 'center' },
  mainCard:  { alignItems: 'center' },
  heroIcon:  { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  autoBadge: { flexDirection: 'row', alignItems: 'center' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
