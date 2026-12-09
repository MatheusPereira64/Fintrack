import React, { useEffect, useCallback, useMemo, useState, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Platform, StatusBar, Pressable,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useTabBarInsets } from '../../../hooks/useTabBarInsets';

import { useTheme }             from '../../../hooks/useTheme';
import { useTransactionStore }  from '../../../store/transactionStore';
import { useAccountStore }      from '../../../store/accountStore';
import { useSettingsStore }     from '../../../store/settingsStore';
import { useBudgetStore }       from '../../../store/budgetStore';
import { NotificationManager, TransactionEvent } from '../../../services/NotificationManager';
import { InsightService }       from '../../../services/InsightService';
import { WidgetService }        from '../../../services/WidgetService';

import { BalanceCard }    from '../components/BalanceCard';
import { SpendingChart }  from '../components/SpendingChart';
import { CategoryChart }  from '../components/CategoryChart';
import { FinanceSnapshotCard } from '../components/FinanceSnapshotCard';
import { SpendTodayCard } from '../components/SpendTodayCard';
import { UpcomingInstallmentsCard } from '../components/UpcomingInstallmentsCard';
import { UpcomingBillsCard } from '../components/UpcomingBillsCard';
import { MonthSummarySheet } from '../components/MonthSummarySheet';
import { CategoryComparisonCard } from '../components/CategoryComparisonCard';
import { TransactionItem } from '../../../components/TransactionItem';
import { Icon } from '../../../components/Icon';
import { AppButton } from '../../../components/AppButton';

import { subtractMonths, addMonths } from '../../../utils/date';
import { formatCurrency }           from '../../../utils/currency';

const FAB_SIZE = 56;

export function DashboardScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, shadows, typography } = useTheme();
  const { top: safeTop } = useTabBarInsets();

  const transactions     = useTransactionStore(s => s.transactions);
  const summary          = useTransactionStore(s => s.summary);
  const currentMonth     = useTransactionStore(s => s.currentMonth);
  const categorySpending = useTransactionStore(s => s.categorySpending);
  const monthlyTotals    = useTransactionStore(s => s.monthlyTotals);
  const isLoading        = useTransactionStore(s => s.isLoading);
  const loadByMonth      = useTransactionStore(s => s.loadByMonth);
  const loadMonthlyTotals = useTransactionStore(s => s.loadMonthlyTotals);

  const accounts     = useAccountStore(s => s.accounts);
  const totalBalance = useAccountStore(s => s.totalBalance);
  const cardDebt     = useAccountStore(s => s.cardDebt);
  const budgetLimit  = useSettingsStore(s => s.settings.budgetLimit);
  const [showSummary, setShowSummary] = useState(false);
  const loadAccounts = useAccountStore(s => s.loadAccounts);
  const userName     = useSettingsStore(s => s.settings.userName);
  const notifOn      = useSettingsStore(s => s.settings.notificationPermissionGranted);
  const syncSpent    = useBudgetStore(s => s.syncSpent);

  const [insights, setInsights] = useState<any[]>([]);
  const [toast, setToast]       = useState<{ message: string; amount: number } | null>(null);
  const [snapKey, setSnapKey]   = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentDate = useMemo(
    () => new Date(currentMonth.year, currentMonth.month - 1, 1),
    [currentMonth],
  );

  const onTransaction = useCallback((ev: TransactionEvent) => {
    setToast({ message: ev.description, amount: ev.amount });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    NotificationManager.addObserver(onTransaction);
    return () => {
      NotificationManager.removeObserver(onTransaction);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [onTransaction]);

  // ── Carregamento inicial ───────────────────────────────────────────────────
  useEffect(() => {
    const init = async () => {
      await Promise.all([
        loadByMonth(currentMonth.year, currentMonth.month),
        loadAccounts(),
        loadMonthlyTotals(),
      ]);
      const generated = await InsightService.generateAndSave();
      setInsights(generated.slice(0, 3));
      setSnapKey(k => k + 1);
    };
    init();
    // Carrega o mês atual uma vez na montagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onRefresh = useCallback(async () => {
    await Promise.all([
      loadByMonth(currentMonth.year, currentMonth.month),
      loadAccounts(),
      loadMonthlyTotals(),
    ]);
    await syncSpent(currentMonth.year, currentMonth.month);
    const generated = await InsightService.generateAndSave();
    setInsights(generated.slice(0, 3));
    setSnapKey(k => k + 1);
  }, [currentMonth, loadAccounts, loadByMonth, loadMonthlyTotals, syncSpent]);

  // ── Navegação de mês ───────────────────────────────────────────────────────
  const goToPrevMonth = useCallback(() => {
    const prev = subtractMonths(currentDate, 1);
    loadByMonth(prev.getFullYear(), prev.getMonth() + 1);
  }, [currentDate, loadByMonth]);

  const goToNextMonth = useCallback(() => {
    const next = addMonths(currentDate, 1);
    if (next <= new Date()) {
      loadByMonth(next.getFullYear(), next.getMonth() + 1);
    }
  }, [currentDate, loadByMonth]);

  const canGoNext = useMemo(() => addMonths(currentDate, 1) <= new Date(), [currentDate]);

  // O widget mostra sempre o mês atual: atualiza quando os números desse mês mudam.
  useEffect(() => {
    if (!canGoNext) void WidgetService.update(summary, currentDate);
  }, [canGoNext, summary, currentDate]);

  const openAddTransaction = useCallback(() => {
    navigation.navigate('Transactions', { screen: 'AddTransaction', initial: false });
  }, [navigation]);

  const recentTransactions = useMemo(() => transactions.slice(0, 6), [transactions]);

  const SEVERITY_COLORS: Record<string, string> = {
    info:     colors.info,
    warning:  colors.warning,
    critical: colors.error,
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar
        barStyle={colors.text === '#111827' ? 'dark-content' : 'light-content'}
        backgroundColor={colors.background}
        translucent
      />

      {/* Toast de transação automática */}
      {toast && (
        <Animated.View
          entering={FadeInDown.duration(300)}
          style={[
            styles.toast,
            {
              backgroundColor: colors.primary,
              top: safeTop + spacing.sm,
              borderRadius: borderRadius.lg,
              marginHorizontal: spacing.base,
            },
          ]}
        >
          <Icon name="auto" size={20} color={colors.onPrimary} />
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <Text style={[typography.styles.labelLarge, { color: colors.onPrimary }]}>
              {t('dashboard.transactionRegistered')}
            </Text>
            <Text style={[typography.styles.bodySmall, { color: colors.onPrimary, opacity: 0.85 }]} numberOfLines={1}>
              {toast.message} · {formatCurrency(toast.amount)}
            </Text>
          </View>
        </Animated.View>
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: safeTop + (Platform.OS === 'android' ? 12 : 8),
          paddingBottom: FAB_SIZE + spacing.xl + spacing.base,
        }}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Saudação */}
        <View style={[styles.greeting, { paddingHorizontal: spacing.base, marginBottom: spacing.md }]}>
          <View style={styles.greetingText}>
            <Text style={[typography.styles.bodyMedium, { color: colors.textSecondary }]} numberOfLines={1}>
              {userName ? t('dashboard.helloName', { name: userName }) : t('dashboard.hello')}
            </Text>
            <Text style={[typography.styles.headlineSmall, { color: colors.text }]}>
              {t('dashboard.financialSummary')}
            </Text>
          </View>
          <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setShowSummary(true)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('monthSummary.open')}
            style={[styles.iconChip, { backgroundColor: colors.surfaceVariant, borderRadius: borderRadius.full }]}
          >
            <Icon name="share" size={16} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('More', { screen: 'Settings', initial: false })}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.monitorStatus', {
              status: notifOn ? t('dashboard.active') : t('dashboard.inactive'),
            })}
            style={[
              styles.monitorBadge,
              {
                backgroundColor: notifOn
                  ? `${colors.success}20` : `${colors.warning}20`,
                borderRadius: borderRadius.full,
                borderWidth: 1,
                borderColor: notifOn ? colors.success : colors.warning,
              },
            ]}
          >
            <Icon
              name="bell"
              size={12}
              color={notifOn ? colors.success : colors.warning}
            />
            <Text style={[
              typography.styles.caption,
              { color: notifOn ? colors.success : colors.warning, marginLeft: 4 },
            ]}>
              {notifOn ? t('dashboard.active') : t('dashboard.inactive')}
            </Text>
          </TouchableOpacity>
          </View>
        </View>

        {/* Sem acesso às notificações o app não registra nada sozinho: avisa com destaque. */}
        {!notifOn && Platform.OS === 'android' && (
          <TouchableOpacity
            onPress={() => navigation.navigate('More', { screen: 'Settings', initial: false })}
            accessibilityRole="button"
            activeOpacity={0.85}
            style={[styles.monitorBanner, {
              backgroundColor: `${colors.warning}1A`,
              borderColor: `${colors.warning}66`,
              borderRadius: borderRadius.xl,
              marginHorizontal: spacing.base,
              marginBottom: spacing.md,
              padding: spacing.md,
            }]}
          >
            <Icon name="bell" size={20} color={colors.warning} />
            <View style={{ flex: 1, marginHorizontal: spacing.md }}>
              <Text style={[typography.styles.titleSmall, { color: colors.text }]}>{t('dashboard.monitorOffTitle')}</Text>
              <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: 2 }]}>
                {t('dashboard.monitorOffHint')}
              </Text>
            </View>
            <Text style={[typography.styles.labelLarge, { color: colors.warning }]}>{t('dashboard.monitorOffAction')}</Text>
          </TouchableOpacity>
        )}

        <BalanceCard
          totalBalance={totalBalance}
          cardDebt={cardDebt}
          income={summary.income}
          expense={summary.expense}
          count={summary.count}
          currentDate={currentDate}
          onPrevMonth={goToPrevMonth}
          onNextMonth={goToNextMonth}
          canGoNext={canGoNext}
        />

        {/* "Quanto posso gastar hoje" só faz sentido no mês corrente. */}
        {!canGoNext && (
          <SpendTodayCard
            limit={budgetLimit}
            spent={summary.expense}
            onSetLimit={() => navigation.navigate('More', { screen: 'Preferences', initial: false })}
          />
        )}

        <UpcomingBillsCard onPress={() => navigation.navigate('More', { screen: 'Bills', initial: false })} />

        <FinanceSnapshotCard refreshKey={snapKey} />

        <UpcomingInstallmentsCard refreshKey={snapKey} />

        {monthlyTotals.length > 0 && (
          <View style={{ marginTop: spacing.xl }}>
            <SpendingChart data={monthlyTotals} />
          </View>
        )}

        {/* Gráfico de categorias */}
        {categorySpending.length > 0 && (
          <View style={{ marginTop: spacing.base }}>
            <CategoryChart data={categorySpending} />
          </View>
        )}

        {/* Variação por categoria em relação ao mês anterior */}
        <View style={{ marginTop: spacing.base }}>
          <CategoryComparisonCard current={categorySpending} currentDate={currentDate} refreshKey={snapKey} />
        </View>

        {/* Insights */}
        {insights.length > 0 && (
          <View style={{ paddingHorizontal: spacing.base, marginTop: spacing.xl }}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitle}>
                <Icon name="insights" size={20} color={colors.primary} />
                <Text style={[typography.styles.titleLarge, { color: colors.text }]}>
                  {t('dashboard.insights')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => navigation.navigate('More', { screen: 'Insights', initial: false })}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
              >
                <Text style={[typography.styles.labelLarge, { color: colors.primary }]}>
                  {t('dashboard.seeAllInsights')}
                </Text>
              </TouchableOpacity>
            </View>
            {insights.map((insight, i) => (
              <Animated.View
                key={i}
                entering={FadeInDown.delay(i * 80).duration(400)}
                style={[
                  styles.insightCard,
                  {
                    backgroundColor: colors.card,
                    borderRadius:    borderRadius.lg,
                    borderLeftWidth: 3,
                    borderLeftColor: SEVERITY_COLORS[insight.severity] ?? colors.primary,
                    padding:         spacing.base,
                    marginBottom:    spacing.sm,
                    ...shadows.sm,
                  },
                ]}
              >
                <Text style={[typography.styles.titleSmall, { color: colors.text }]}>
                  {insight.title}
                </Text>
                <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: 2 }]}>
                  {insight.description}
                </Text>
              </Animated.View>
            ))}
          </View>
        )}

        {/* Últimas transações */}
        <View style={{ paddingHorizontal: spacing.base, marginTop: spacing.xl }}>
          <View style={styles.sectionHeader}>
            <Text style={[typography.styles.titleLarge, { color: colors.text }]}>
              {t('dashboard.recentMovements')}
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Transactions')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
            >
              <Text style={[typography.styles.labelLarge, { color: colors.primary }]}>
                {t('dashboard.seeAll')}
              </Text>
            </TouchableOpacity>
          </View>

          {recentTransactions.length === 0 ? (
            <View style={[
              styles.empty,
              { backgroundColor: colors.surfaceVariant, borderRadius: borderRadius.xl, padding: spacing.xl },
            ]}>
              <Icon name="bell" size={40} color={colors.textTertiary} style={{ alignSelf: 'center' }} />
              <Text style={[typography.styles.titleSmall, { color: colors.text, textAlign: 'center', marginTop: spacing.sm }]}>
                {t('dashboard.noTransactionsYet')}
              </Text>
              <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xs }]}>
                {t('dashboard.noTransactionsHint')}
              </Text>
              <AppButton
                label={t('dashboard.addFirstTransaction')}
                icon="add"
                onPress={openAddTransaction}
                style={{ alignSelf: 'center', marginTop: spacing.base }}
              />
            </View>
          ) : (
            recentTransactions.map((tx, idx) => (
              <TransactionItem
                key={tx.id}
                transaction={tx}
                showDate
                index={idx}
                animate={idx < 6}
                onPress={() => navigation.navigate('Transactions', {
                  screen: 'TransactionDetail', params: { transactionId: tx.id }, initial: false,
                })}
              />
            ))
          )}
        </View>

        {/* Cards de contas */}
        {accounts.length > 0 && (
          <View style={{ paddingHorizontal: spacing.base, marginTop: spacing.xl }}>
            <View style={styles.sectionHeader}>
              <Text style={[typography.styles.titleLarge, { color: colors.text }]}>
                {t('dashboard.yourAccounts')}
              </Text>
              <TouchableOpacity
                onPress={() => navigation.navigate('Accounts')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
              >
                <Text style={[typography.styles.labelLarge, { color: colors.primary }]}>
                  {t('dashboard.manage')}
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.base }}>
              <View style={{ flexDirection: 'row', paddingHorizontal: spacing.base, gap: spacing.sm }}>
                {accounts.map(acc => (
                  <TouchableOpacity
                    key={acc.id}
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate('Accounts')}
                    accessibilityRole="button"
                    style={[{
                      backgroundColor: acc.color,
                      borderRadius: borderRadius.xl,
                      padding: spacing.base,
                      minWidth: 160,
                    }]}
                  >
                    <View style={[{ backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: borderRadius.full, width: 36, height: 36, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.sm }]}>
                      <Icon name="bank" size={18} color="#FFF" />
                    </View>
                    <Text style={[typography.styles.labelSmall, { color: 'rgba(255,255,255,0.8)' }]}>
                      {acc.name}
                    </Text>
                    <Text style={[typography.styles.titleMedium, { color: '#FFF', marginTop: 2 }]}>
                      {formatCurrency(acc.balance)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>
        )}
      </ScrollView>

      <MonthSummarySheet
        visible={showSummary}
        onClose={() => setShowSummary(false)}
        date={currentDate}
        income={summary.income}
        expense={summary.expense}
        categories={categorySpending}
      />

      {/* Faixa atrás da barra de status: o conteúdo rolado não passa por baixo dos ícones. */}
      <View pointerEvents="none" style={[styles.statusScrim, { height: safeTop, backgroundColor: colors.background }]} />

      {/* Atalho para o lançamento manual */}
      <Pressable
        onPress={openAddTransaction}
        accessibilityRole="button"
        accessibilityLabel={t('a11y.addTransaction')}
        style={({ pressed }) => [styles.fab, {
          backgroundColor: colors.primary,
          right:  spacing.base,
          bottom: spacing.base,
          opacity: pressed ? 0.85 : 1,
          ...shadows.lg,
        }]}
      >
        <Icon name="add" size={28} color={colors.onPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1 },
  greeting:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  greetingText: { flex: 1, minWidth: 0 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconChip:     { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  monitorBanner: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  statusScrim: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5 },
  fab: {
    position: 'absolute', width: FAB_SIZE, height: FAB_SIZE, borderRadius: FAB_SIZE / 2,
    alignItems: 'center', justifyContent: 'center',
  },
  monitorBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 },
  toast: {
    position:       'absolute',
    zIndex:         999,
    left:           0, right: 0,
    flexDirection:  'row',
    alignItems:     'center',
    padding:        12,
    shadowColor:    '#000',
    shadowOffset:   { width: 0, height: 4 },
    shadowOpacity:  0.2,
    shadowRadius:   8,
    elevation:      10,
  },
  insightCard:   {},
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  empty:         { alignItems: 'center' },
});
