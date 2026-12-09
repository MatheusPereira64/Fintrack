import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../hooks/useTheme';
import { AppHeader } from '../../../components/AppHeader';
import { IconButton } from '../../../components/AppButton';
import { Icon } from '../../../components/Icon';
import { useSafeBottomPadding } from '../../../hooks/useScreenPadding';
import { TransactionRepository } from '../../../database/repositories/TransactionRepository';
import { Transaction } from '../../../models/types';
import { formatCurrency, formatPercent } from '../../../utils/currency';
import { formatDate } from '../../../utils/date';
import { buildYearReport, MonthTotals } from '../../../utils/yearReport';

const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] as const;
const TOP_CATEGORIES = 5;
const CHART_HEIGHT = 120;

interface YearData {
  months:     MonthTotals[];
  categories: Array<{ categoryId: number | null; name: string; total: number; color: string }>;
  largest:    Transaction | null;
}

/** Retrospectiva do ano: totais, mês a mês, maiores categorias e destaques. */
export function YearReportScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography, shadows } = useTheme();
  const bottomPad = useSafeBottomPadding(24);
  const thisYear = new Date().getFullYear();

  const [years, setYears] = useState<number[]>([thisYear]);
  const [year, setYear]   = useState(thisYear);
  const [data, setData]   = useState<YearData | null>(null);

  useEffect(() => {
    TransactionRepository.yearsWithData()
      .then(found => setYears(found.includes(thisYear) ? found : [thisYear, ...found]))
      .catch(() => undefined);
  }, [thisYear]);

  const load = useCallback(async (y: number) => {
    setData(null);
    const [months, categories, largest] = await Promise.all([
      TransactionRepository.yearMonthlyTotals(y),
      TransactionRepository.yearSpendingByCategory(y),
      TransactionRepository.yearLargestExpense(y),
    ]);
    setData({ months, categories, largest });
  }, []);

  useEffect(() => { load(year).catch(() => setData({ months: [], categories: [], largest: null })); }, [year, load]);

  const report = useMemo(() => (data && data.months.length ? buildYearReport(data.months) : null), [data]);
  const monthName = (m: number) => t(`common.monthsShort.${MONTH_KEYS[m - 1]}`);

  const idx = years.indexOf(year);
  const olderYear = idx >= 0 && idx < years.length - 1 ? years[idx + 1] : undefined;
  const newerYear = idx > 0 ? years[idx - 1] : undefined;

  const card = {
    backgroundColor: colors.card, borderRadius: borderRadius.xl,
    padding: spacing.base, marginBottom: spacing.base, ...shadows.sm,
  };
  const maxBar = data ? Math.max(1, ...data.months.map(m => Math.max(m.income, m.expense))) : 1;
  const totalSpent = data?.categories.reduce((s, c) => s + c.total, 0) ?? 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader title={t('yearReport.title')} onBack={() => navigation.goBack()} />

      <View style={[styles.yearRow, { paddingHorizontal: spacing.base, paddingTop: spacing.base }]}>
        <IconButton
          name="back" size={22} color={olderYear ? colors.text : colors.textTertiary}
          onPress={() => olderYear && setYear(olderYear)}
          accessibilityLabel={t('yearReport.previousYear')}
        />
        <Text accessibilityRole="header" style={[typography.styles.titleLarge, { color: colors.text, marginHorizontal: spacing.lg }]}>
          {year}
        </Text>
        <IconButton
          name="forward" size={22} color={newerYear ? colors.text : colors.textTertiary}
          onPress={() => newerYear && setYear(newerYear)}
          accessibilityLabel={t('yearReport.nextYear')}
        />
      </View>

      {!data || !report ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing['2xl'] }} />
      ) : report.activeMonths === 0 ? (
        <View style={[styles.empty, { backgroundColor: colors.surfaceVariant, borderRadius: borderRadius.xl, margin: spacing.base, padding: spacing['2xl'] }]}>
          <Icon name="calendar" size={40} color={colors.textTertiary} />
          <Text style={[typography.styles.titleSmall, { color: colors.text, marginTop: spacing.md, textAlign: 'center' }]}>
            {t('yearReport.empty', { year })}
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: bottomPad + 24 }}>
          {/* Totais */}
          <View style={card}>
            <Text style={[typography.styles.labelLarge, { color: colors.textSecondary }]}>
              {report.saved >= 0 ? t('yearReport.saved') : t('yearReport.overspent')}
            </Text>
            <Text style={[typography.styles.headlineMedium, { color: report.saved >= 0 ? colors.income : colors.expense, marginTop: 2 }]}>
              {formatCurrency(Math.abs(report.saved))}
            </Text>
            {report.savingsRate !== null && (
              <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: 2 }]}>
                {t('yearReport.savingsRate', { rate: formatPercent(Math.max(0, report.savingsRate) * 100, 0) })}
              </Text>
            )}
            <View style={[styles.totalsRow, { marginTop: spacing.md }]}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.styles.caption, { color: colors.textSecondary }]}>{t('yearReport.income')}</Text>
                <Text style={[typography.styles.titleSmall, { color: colors.income }]}>{formatCurrency(report.income)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.styles.caption, { color: colors.textSecondary }]}>{t('yearReport.expense')}</Text>
                <Text style={[typography.styles.titleSmall, { color: colors.expense }]}>{formatCurrency(report.expense)}</Text>
              </View>
            </View>
          </View>

          {/* Mês a mês */}
          <View style={card}>
            <Text style={[typography.styles.titleSmall, { color: colors.text, marginBottom: spacing.md }]}>{t('yearReport.byMonth')}</Text>
            <View style={[styles.chart, { height: CHART_HEIGHT }]}>
              {data.months.map(m => (
                <View key={m.month} style={styles.chartCol} accessible accessibilityLabel={
                  `${monthName(m.month)}: ${t('yearReport.income')} ${formatCurrency(m.income)}, ${t('yearReport.expense')} ${formatCurrency(m.expense)}`
                }>
                  <View style={styles.bars}>
                    <View style={[styles.bar, { height: (m.income / maxBar) * CHART_HEIGHT, backgroundColor: colors.income }]} />
                    <View style={[styles.bar, { height: (m.expense / maxBar) * CHART_HEIGHT, backgroundColor: colors.expense }]} />
                  </View>
                </View>
              ))}
            </View>
            <View style={styles.chartLabels}>
              {data.months.map(m => (
                <Text key={m.month} style={[typography.styles.labelSmall, styles.chartLabel, { color: colors.textTertiary }]} numberOfLines={1}>
                  {monthName(m.month).slice(0, 1).toUpperCase()}
                </Text>
              ))}
            </View>
          </View>

          {/* Destaques */}
          <View style={card}>
            <Text style={[typography.styles.titleSmall, { color: colors.text, marginBottom: spacing.sm }]}>{t('yearReport.highlights')}</Text>
            {[
              report.topExpenseMonth && {
                icon: 'trending-up' as const, color: colors.expense,
                text: t('yearReport.topMonth', {
                  month: monthName(report.topExpenseMonth),
                  amount: formatCurrency(data.months[report.topExpenseMonth - 1].expense),
                }),
              },
              report.bestMonth && {
                icon: 'star' as const, color: colors.income,
                text: t('yearReport.bestMonth', {
                  month: monthName(report.bestMonth),
                  amount: formatCurrency(data.months[report.bestMonth - 1].income - data.months[report.bestMonth - 1].expense),
                }),
              },
              {
                icon: 'calendar' as const, color: colors.primary,
                text: t('yearReport.avgExpense', { amount: formatCurrency(report.avgMonthlyExpense) }),
              },
              data.largest && {
                icon: 'expense' as const, color: colors.warning,
                text: t('yearReport.largest', {
                  description: data.largest.description,
                  amount: formatCurrency(Math.abs(data.largest.amount)),
                  date: formatDate(data.largest.date, 'short'),
                }),
              },
            ].filter(Boolean).map((h, i) => h && (
              <View key={i} style={[styles.highlight, { marginTop: i ? spacing.sm : 0 }]}>
                <Icon name={h.icon} size={18} color={h.color} />
                <Text style={[typography.styles.bodyMedium, { color: colors.text, marginLeft: spacing.sm, flex: 1 }]}>{h.text}</Text>
              </View>
            ))}
          </View>

          {/* Categorias */}
          {data.categories.length > 0 && (
            <View style={card}>
              <Text style={[typography.styles.titleSmall, { color: colors.text, marginBottom: spacing.md }]}>{t('yearReport.topCategories')}</Text>
              {data.categories.slice(0, TOP_CATEGORIES).map(cat => {
                const share = totalSpent > 0 ? cat.total / totalSpent : 0;
                return (
                  <View key={String(cat.categoryId)} style={{ marginBottom: spacing.sm }}>
                    <View style={styles.catRow}>
                      <Text style={[typography.styles.bodyMedium, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                        {cat.categoryId == null ? t('transactionDetail.noCategory') : cat.name}
                      </Text>
                      <Text style={[typography.styles.labelLarge, { color: colors.text }]}>{formatCurrency(cat.total)}</Text>
                    </View>
                    <View style={[styles.track, { backgroundColor: colors.surfaceVariant, marginTop: 4 }]}>
                      <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: cat.color }]} />
                    </View>
                    <Text style={[typography.styles.caption, { color: colors.textTertiary, marginTop: 2 }]}>
                      {t('yearReport.share', { percent: formatPercent(share * 100, 0) })}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1 },
  yearRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  empty:       { alignItems: 'center' },
  totalsRow:   { flexDirection: 'row' },
  chart:       { flexDirection: 'row', alignItems: 'flex-end' },
  chartCol:    { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  bars:        { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  bar:         { width: 6, borderRadius: 3, minHeight: 0 },
  chartLabels: { flexDirection: 'row', marginTop: 4 },
  chartLabel:  { flex: 1, textAlign: 'center' },
  highlight:   { flexDirection: 'row', alignItems: 'center' },
  catRow:      { flexDirection: 'row', alignItems: 'center' },
  track:       { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill:        { height: '100%', borderRadius: 3 },
});
