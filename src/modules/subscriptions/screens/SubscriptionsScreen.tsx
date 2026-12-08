import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../hooks/useTheme';
import { useCategoryStore } from '../../../store/categoryStore';
import { AppHeader } from '../../../components/AppHeader';
import { Icon } from '../../../components/Icon';
import { useSafeBottomPadding } from '../../../hooks/useScreenPadding';
import { TransactionRepository } from '../../../database/repositories/TransactionRepository';
import { detectSubscriptions, Subscription } from '../../../utils/subscriptions';
import { formatCurrency } from '../../../utils/currency';
import { formatDate, subtractMonths, toLocalISODate } from '../../../utils/date';
import { resolveCategoryIcon } from '../../../utils/categoryIcon';

const LOOKBACK_MONTHS = 6;

/** Despesas recorrentes encontradas no histórico, com aviso de aumento de preço. */
export function SubscriptionsScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography, shadows } = useTheme();
  const getCategoryById = useCategoryStore(s => s.getCategoryById);
  const bottomPad = useSafeBottomPadding(24);
  const [subs, setSubs] = useState<Subscription[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const since = toLocalISODate(subtractMonths(new Date(), LOOKBACK_MONTHS));
    const expenses = await TransactionRepository.findExpensesSince(since).catch(() => []);
    setSubs(detectSubscriptions(expenses));
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const total = (subs ?? []).reduce((sum, s) => sum + s.amount, 0);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader title={t('subscriptions.title')} onBack={() => navigation.goBack()} />
      <FlatList
        data={subs ?? []}
        keyExtractor={s => s.key}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={{ padding: spacing.base, paddingBottom: bottomPad + 24 }}
        ListHeaderComponent={
          subs && subs.length > 0 ? (
            <View style={[styles.summary, {
              backgroundColor: colors.card, borderRadius: borderRadius.xl,
              padding: spacing.base, marginBottom: spacing.base, ...shadows.sm,
            }]}>
              <Text style={[typography.styles.labelLarge, { color: colors.textSecondary }]}>
                {t('subscriptions.monthlyTotal')}
              </Text>
              <Text style={[typography.styles.headlineSmall, { color: colors.text, marginTop: 2 }]}>
                {formatCurrency(total)}
              </Text>
              <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: spacing.xs }]}>
                {t('subscriptions.yearlyTotal', { amount: formatCurrency(total * 12) })}
              </Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          subs === null ? null : (
            <View style={[styles.empty, {
              backgroundColor: colors.surfaceVariant, borderRadius: borderRadius.xl,
              padding: spacing['2xl'], marginTop: spacing.xl,
            }]}>
              <Icon name="repeat" size={40} color={colors.textTertiary} />
              <Text style={[typography.styles.titleSmall, { color: colors.text, marginTop: spacing.md, textAlign: 'center' }]}>
                {t('subscriptions.emptyTitle')}
              </Text>
              <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: spacing.xs, textAlign: 'center' }]}>
                {t('subscriptions.emptyHint', { months: LOOKBACK_MONTHS })}
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const category = item.categoryId ? getCategoryById(item.categoryId) : undefined;
          const tint = category?.color ?? colors.primary;
          return (
            <View style={[styles.row, {
              backgroundColor: colors.card, borderRadius: borderRadius.lg,
              padding: spacing.base, marginBottom: spacing.sm,
            }]}>
              <View style={[styles.icon, { backgroundColor: `${tint}22`, borderRadius: borderRadius.md }]}>
                <Icon name={resolveCategoryIcon(category?.name, 'repeat')} size={20} color={tint} />
              </View>
              <View style={styles.info}>
                <Text style={[typography.styles.titleSmall, { color: colors.text }]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={[typography.styles.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
                  {t('subscriptions.meta', { months: item.months, date: formatDate(item.lastDate, 'short') })}
                </Text>
                {item.increased && item.previousAmount != null && (
                  <View style={[styles.badge, { backgroundColor: `${colors.warning}22`, borderRadius: borderRadius.full, marginTop: spacing.xs }]}>
                    <Icon name="trending-up" size={12} color={colors.warning} />
                    <Text style={[typography.styles.labelSmall, { color: colors.warning, marginLeft: 4 }]}>
                      {t('subscriptions.increased', { from: formatCurrency(item.previousAmount) })}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[typography.styles.titleSmall, { color: colors.expense }]}>
                {formatCurrency(item.amount)}
              </Text>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  summary:   {},
  empty:     { alignItems: 'center' },
  row:       { flexDirection: 'row', alignItems: 'center' },
  icon:      { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  info:      { flex: 1, marginRight: 8, minWidth: 0 },
  badge:     { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2 },
});
