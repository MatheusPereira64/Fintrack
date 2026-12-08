import React, { memo, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle,
  withSpring, withTiming, FadeInDown,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useTheme }     from '../../../hooks/useTheme';
import { palette }      from '../../../theme/colors';
import { Icon }         from '../../../components/Icon';
import { AnimatedNumber } from '../../../components/AnimatedNumber';
import { formatMonthYear } from '../../../utils/date';
import { formatCurrency } from '../../../utils/currency';

interface BalanceCardProps {
  totalBalance: number;
  /** Dívida dos cartões já descontada do patrimônio. */
  cardDebt?:    number;
  income:       number;
  expense:      number;
  count:        number;
  currentDate:  Date;
  onPrevMonth:  () => void;
  onNextMonth:  () => void;
  canGoNext?:   boolean;
}

export const BalanceCard = memo(function BalanceCard({
  totalBalance, cardDebt = 0, income, expense, count, currentDate, onPrevMonth, onNextMonth, canGoNext = true,
}: BalanceCardProps) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography, isDark } = useTheme();
  const scale = useSharedValue(0.95);
  const opacity = useSharedValue(0);

  useEffect(() => {
    scale.value   = withSpring(1, { damping: 12, stiffness: 150 });
    opacity.value = withTiming(1, { duration: 400 });
    // Shared values do Reanimated são estáveis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity:   opacity.value,
  }));

  const balance = income - expense;
  const isPositive = balance >= 0;

  return (
    <Animated.View entering={FadeInDown.duration(500).springify()} style={animStyle}>
      <View style={[
        styles.card,
        {
          // No tema escuro o roxo principal é claro; o cartão usa um tom escuro
          // para manter o texto branco legível.
          backgroundColor: isDark ? palette.purple800 : colors.primary,
          borderRadius:     borderRadius['2xl'],
          marginHorizontal: spacing.base,
          padding:          spacing.xl,
        },
      ]}>
        <View style={[styles.circle1, { borderColor: 'rgba(255,255,255,0.1)' }]} />
        <View style={[styles.circle2, { borderColor: 'rgba(255,255,255,0.07)' }]} />

        <View style={styles.monthRow}>
          <TouchableOpacity
            onPress={onPrevMonth}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.previousMonth')}
          >
            <Icon name="back" size={22} color="rgba(255,255,255,0.85)" />
          </TouchableOpacity>
          <Text style={[typography.styles.labelLarge, styles.monthText]}>
            {formatMonthYear(currentDate)}
          </Text>
          <TouchableOpacity
            onPress={onNextMonth}
            disabled={!canGoNext}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.nextMonth')}
            accessibilityState={{ disabled: !canGoNext }}
            style={{ opacity: canGoNext ? 1 : 0.35 }}
          >
            <Icon name="forward" size={22} color="rgba(255,255,255,0.85)" />
          </TouchableOpacity>
        </View>

        <Text style={[typography.styles.labelMedium, styles.label]}>
          {t('balanceCard.totalWealth')}
        </Text>
        <AnimatedNumber
          value={totalBalance}
          style={[typography.styles.displaySmall, styles.totalBalance, cardDebt > 0 && styles.totalWithDebt]}
          duration={600}
          fit
        />
        {cardDebt > 0 && (
          <Text style={[typography.styles.caption, styles.debt]}>
            {t('balanceCard.cardDebt', { amount: formatCurrency(cardDebt) })}
          </Text>
        )}

        <View style={[styles.divider, { backgroundColor: 'rgba(255,255,255,0.2)' }]} />

        <View style={styles.metricsRow}>
          <View style={styles.metric}>
            <Icon name="income" size={18} color="#86EFAC" />
            <AnimatedNumber value={income} style={[typography.styles.titleSmall, styles.incomeText]} duration={700} fit />
            <Text style={styles.metricLabel}>{t('balanceCard.income')}</Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: 'rgba(255,255,255,0.2)' }]} />
          <View style={styles.metric}>
            <Icon name="expense" size={18} color="#FCA5A5" />
            <AnimatedNumber value={expense} style={[typography.styles.titleSmall, styles.expenseText]} duration={700} fit />
            <Text style={styles.metricLabel}>{t('balanceCard.expense')}</Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: 'rgba(255,255,255,0.2)' }]} />
          <View style={styles.metric}>
            <Icon
              name={isPositive ? 'trending-up' : 'trending-down'}
              size={18}
              color={isPositive ? '#86EFAC' : '#FCA5A5'}
            />
            <AnimatedNumber
              value={Math.abs(balance)}
              style={[typography.styles.titleSmall, isPositive ? styles.incomeText : styles.expenseText]}
              duration={700}
              fit
            />
            <Text style={styles.metricLabel}>{t('balanceCard.balance')}</Text>
          </View>
        </View>

        <View style={[styles.countBadge, { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
          <Text style={styles.countText}>
            {count === 1
              ? t('balanceCard.transactionCount', { count })
              : t('balanceCard.transactionCountPlural', { count })}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  circle1: {
    position: 'absolute', width: 200, height: 200,
    borderRadius: 100, borderWidth: 40,
    top: -80, right: -60,
  },
  circle2: {
    position: 'absolute', width: 140, height: 140,
    borderRadius: 70, borderWidth: 30,
    bottom: -40, left: -40,
  },
  monthRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 16, marginBottom: 8,
  },
  monthText:   { color: 'rgba(255,255,255,0.9)' },
  label:       { color: 'rgba(255,255,255,0.7)', marginBottom: 4 },
  totalBalance: { color: '#FFFFFF', marginBottom: 16 },
  totalWithDebt: { marginBottom: 2 },
  debt:        { color: 'rgba(255,255,255,0.75)', marginBottom: 16 },
  divider:     { height: 1, marginBottom: 16 },
  metricsRow:  { flexDirection: 'row', alignItems: 'center' },
  metric:      { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  metricDivider: { width: 1, height: 40 },
  metricLabel: { color: 'rgba(255,255,255,0.65)', fontSize: 11, marginTop: 2 },
  incomeText:  { color: '#86EFAC' },
  expenseText: { color: '#FCA5A5' },
  countBadge:  { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4, alignSelf: 'center', marginTop: 12 },
  countText:   { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
});
