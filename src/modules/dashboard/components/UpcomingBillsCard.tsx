import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../hooks/useTheme';
import { Icon } from '../../../components/Icon';
import { useBillStore } from '../../../store/billStore';
import { formatCurrency } from '../../../utils/currency';
import { billStatus, daysToDue } from '../../../utils/bills';

const MAX_ROWS = 3;

/** Contas a pagar atrasadas ou que vencem nos próximos dias. Some quando não há nenhuma. */
export const UpcomingBillsCard = memo(function UpcomingBillsCard({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography, shadows } = useTheme();
  const bills = useBillStore(s => s.bills);

  const urgent = useMemo(
    () => bills.filter(b => ['overdue', 'today', 'soon'].includes(billStatus(b))),
    [bills],
  );
  if (urgent.length === 0) return null;
  const total = urgent.reduce((sum, b) => sum + Math.abs(b.amount), 0);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      style={[{
        backgroundColor: colors.card,
        borderRadius: borderRadius.xl,
        marginHorizontal: spacing.base,
        marginTop: spacing.base,
        padding: spacing.base,
        ...shadows.sm,
      }]}
    >
      <View style={styles.titleRow}>
        <Icon name="boleto" size={18} color={colors.primary} />
        <Text style={[typography.styles.titleSmall, { color: colors.text, marginLeft: spacing.sm, flex: 1 }]}>
          {t('bills.cardTitle')}
        </Text>
        <Text style={[typography.styles.titleSmall, { color: colors.text }]}>{formatCurrency(total)}</Text>
      </View>
      {urgent.slice(0, MAX_ROWS).map(bill => {
        const status = billStatus(bill);
        const days = daysToDue(bill.dueDate);
        const color = status === 'overdue' ? colors.error : colors.warning;
        const when = status === 'overdue' ? t('bills.statusOverdue')
          : status === 'today' ? t('bills.statusToday')
          : t('bills.inDays', { count: days });
        return (
          <View key={bill.id} style={[styles.row, { marginTop: spacing.sm }]}>
            <View style={[styles.dot, { backgroundColor: color }]} />
            <Text style={[typography.styles.bodyMedium, { color: colors.text, flex: 1 }]} numberOfLines={1}>{bill.title}</Text>
            <Text style={[typography.styles.labelMedium, { color, marginHorizontal: spacing.sm }]}>{when}</Text>
            <Text style={[typography.styles.labelLarge, { color: colors.text }]}>{formatCurrency(bill.amount)}</Text>
          </View>
        );
      })}
      {urgent.length > MAX_ROWS && (
        <Text style={[typography.styles.caption, { color: colors.textSecondary, marginTop: spacing.sm }]}>
          {t('bills.more', { count: urgent.length - MAX_ROWS })}
        </Text>
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  row:      { flexDirection: 'row', alignItems: 'center' },
  dot:      { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
});
