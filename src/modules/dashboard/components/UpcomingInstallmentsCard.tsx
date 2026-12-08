import React, { memo, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../hooks/useTheme';
import { Icon } from '../../../components/Icon';
import { TransactionRepository } from '../../../database/repositories/TransactionRepository';
import { projectUpcomingInstallments } from '../../../services/CreditCardInstallmentService';
import { formatCurrency } from '../../../utils/currency';
import { installmentsByMonth } from '../../../utils/planning';

const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] as const;
const MONTHS_AHEAD = 3;

/** Parcelas do cartão que já estão comprometidas nos próximos meses. */
export const UpcomingInstallmentsCard = memo(function UpcomingInstallmentsCard({ refreshKey = 0 }: { refreshKey?: number }) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography, shadows } = useTheme();
  const [months, setMonths] = useState<ReturnType<typeof installmentsByMonth> | null>(null);

  useEffect(() => {
    let active = true;
    TransactionRepository.findAllOpenInstallments()
      .then(open => {
        if (active) setMonths(installmentsByMonth(projectUpcomingInstallments(open, MONTHS_AHEAD), MONTHS_AHEAD));
      })
      .catch(() => { if (active) setMonths(null); });
    return () => { active = false; };
  }, [refreshKey]);

  if (!months || months.every(m => m.amount === 0)) return null;
  const max = Math.max(...months.map(m => m.amount), 1);

  return (
    <View style={[styles.card, {
      backgroundColor: colors.card,
      borderRadius: borderRadius.xl,
      marginHorizontal: spacing.base,
      marginTop: spacing.base,
      padding: spacing.base,
      ...shadows.sm,
    }]}>
      <View style={styles.titleRow}>
        <Icon name="credit-card" size={18} color={colors.primary} />
        <Text style={[typography.styles.titleSmall, { color: colors.text, marginLeft: spacing.sm }]}>
          {t('upcomingInstallments.title')}
        </Text>
      </View>
      <Text style={[typography.styles.caption, { color: colors.textSecondary, marginTop: 2, marginBottom: spacing.md }]}>
        {t('upcomingInstallments.subtitle')}
      </Text>

      {months.map(m => (
        <View key={`${m.year}-${m.month}`} style={[styles.row, { marginBottom: spacing.sm }]}>
          <Text style={[typography.styles.labelLarge, styles.month, { color: colors.textSecondary }]}>
            {t(`common.monthsShort.${MONTH_KEYS[m.month - 1]}`)}
          </Text>
          <View style={[styles.track, { backgroundColor: colors.surfaceVariant }]}>
            <View style={[styles.fill, { width: `${(m.amount / max) * 100}%`, backgroundColor: colors.expense }]} />
          </View>
          <Text style={[typography.styles.labelLarge, styles.value, { color: m.amount > 0 ? colors.text : colors.textTertiary }]}>
            {formatCurrency(m.amount)}
          </Text>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  card:     {},
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  row:      { flexDirection: 'row', alignItems: 'center' },
  month:    { width: 40 },
  track:    { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', marginHorizontal: 8 },
  fill:     { height: '100%', borderRadius: 4 },
  value:    { minWidth: 92, textAlign: 'right' },
});
