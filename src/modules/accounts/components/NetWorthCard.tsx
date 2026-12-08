import React, { memo, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../hooks/useTheme';
import { TransactionRepository } from '../../../database/repositories/TransactionRepository';
import { formatCurrency } from '../../../utils/currency';
import { subtractMonths, toLocalISODate } from '../../../utils/date';
import { MonthAmount, netWorthHistory } from '../../../utils/planning';

const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] as const;
const MONTHS = 6;
const CHART_HEIGHT = 72;

interface Props {
  total:    number;
  cardDebt: number;
  /** Muda quando contas ou transações são recarregadas. */
  refreshKey?: unknown;
}

/** Patrimônio líquido (contas − cartões) e sua evolução nos últimos meses. */
export const NetWorthCard = memo(function NetWorthCard({ total, cardDebt, refreshKey }: Props) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography, shadows } = useTheme();
  const [history, setHistory] = useState<MonthAmount[]>([]);

  useEffect(() => {
    let active = true;
    const start = toLocalISODate(new Date(subtractMonths(new Date(), MONTHS - 1).setDate(1)));
    TransactionRepository.netFlowByMonth(start)
      .then(flows => { if (active) setHistory(netWorthHistory(total, flows, MONTHS)); })
      .catch(() => { if (active) setHistory([]); });
    return () => { active = false; };
  }, [total, refreshKey]);

  const values = history.map(h => h.amount);
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const first = history[0]?.amount ?? total;
  const change = total - first;

  return (
    <View style={[styles.card, {
      backgroundColor: colors.card,
      borderRadius: borderRadius.xl,
      padding: spacing.base,
      marginBottom: spacing.md,
      ...shadows.sm,
    }]}>
      <Text style={[typography.styles.labelLarge, { color: colors.textSecondary }]}>{t('netWorth.title')}</Text>
      <Text style={[typography.styles.headlineSmall, { color: total < 0 ? colors.error : colors.text, marginTop: 2 }]}>
        {formatCurrency(total)}
      </Text>
      <Text style={[typography.styles.caption, { color: colors.textSecondary, marginTop: 2 }]}>
        {cardDebt > 0
          ? t('netWorth.breakdown', { assets: formatCurrency(total + cardDebt), debt: formatCurrency(cardDebt) })
          : t('netWorth.noDebt')}
      </Text>

      {history.length > 1 && (
        <>
          <View style={[styles.chart, { height: CHART_HEIGHT, marginTop: spacing.base }]}>
            {history.map((h, i) => {
              const ratio = (h.amount - min) / (max - min || 1);
              const isLast = i === history.length - 1;
              return (
                <View key={`${h.year}-${h.month}`} style={styles.barSlot}>
                  <View style={[styles.bar, {
                    height: Math.max(4, ratio * CHART_HEIGHT),
                    backgroundColor: isLast ? colors.primary : `${colors.primary}55`,
                    borderRadius: borderRadius.sm,
                  }]} />
                </View>
              );
            })}
          </View>
          <View style={styles.labels}>
            {history.map(h => (
              <Text key={`l-${h.year}-${h.month}`} style={[typography.styles.caption, styles.label, { color: colors.textTertiary }]}>
                {t(`common.monthsShort.${MONTH_KEYS[h.month - 1]}`)}
              </Text>
            ))}
          </View>
          <Text style={[typography.styles.caption, { color: change >= 0 ? colors.income : colors.expense, marginTop: spacing.sm }]}>
            {t(change >= 0 ? 'netWorth.changeUp' : 'netWorth.changeDown', {
              amount: formatCurrency(Math.abs(change)),
              months: history.length - 1,
            })}
          </Text>
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card:    {},
  chart:   { flexDirection: 'row', alignItems: 'flex-end' },
  barSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar:     { width: '55%' },
  labels:  { flexDirection: 'row', marginTop: 4 },
  label:   { flex: 1, textAlign: 'center' },
});
