import React, { memo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../hooks/useTheme';
import { Icon } from '../../../components/Icon';
import { formatCurrency } from '../../../utils/currency';
import { computeDailyAllowance } from '../../../utils/planning';

interface Props {
  /** Limite de gastos do mês (Preferências); sem ele o cartão pede para definir. */
  limit?:     number;
  spent:      number;
  onSetLimit: () => void;
}

/** "Quanto posso gastar hoje": o que sobra do limite dividido pelos dias restantes. */
export const SpendTodayCard = memo(function SpendTodayCard({ limit, spent, onSetLimit }: Props) {
  const { t } = useTranslation();
  const { colors, spacing, borderRadius, typography, shadows } = useTheme();

  const card = [styles.card, {
    backgroundColor: colors.card,
    borderRadius: borderRadius.xl,
    marginHorizontal: spacing.base,
    marginTop: spacing.base,
    padding: spacing.base,
    ...shadows.sm,
  }];

  if (!limit || limit <= 0) {
    return (
      <Pressable
        onPress={onSetLimit}
        accessibilityRole="button"
        style={({ pressed }) => [...card, styles.row, { opacity: pressed ? 0.8 : 1 }]}
      >
        <View style={[styles.icon, { backgroundColor: `${colors.primary}1F`, borderRadius: borderRadius.md }]}>
          <Icon name="budget" size={20} color={colors.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={[typography.styles.titleSmall, { color: colors.text }]}>{t('spendToday.setLimitTitle')}</Text>
          <Text style={[typography.styles.bodySmall, { color: colors.textSecondary, marginTop: 2 }]}>
            {t('spendToday.setLimitHint')}
          </Text>
        </View>
        <Icon name="forward" size={20} color={colors.textTertiary} />
      </Pressable>
    );
  }

  const a = computeDailyAllowance(limit, spent);
  const over = a.remaining < 0;
  const ratio = Math.min(a.usedRatio, 1);
  const barColor = over ? colors.error : a.usedRatio > 0.85 ? colors.warning : colors.success;

  return (
    <View style={card}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={[typography.styles.labelLarge, { color: colors.textSecondary }]}>
            {over ? t('spendToday.overTitle') : t('spendToday.title')}
          </Text>
          <Text
            style={[typography.styles.headlineSmall, { color: over ? colors.error : colors.text, marginTop: 2 }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {over ? formatCurrency(Math.abs(a.remaining)) : formatCurrency(a.perDay)}
          </Text>
        </View>
        <Pressable onPress={onSetLimit} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('spendToday.editLimit')}>
          <Icon name="edit" size={18} color={colors.textTertiary} />
        </Pressable>
      </View>

      <View style={[styles.track, { backgroundColor: colors.surfaceVariant, marginTop: spacing.md }]}>
        <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: barColor }]} />
      </View>

      <Text style={[typography.styles.caption, { color: colors.textSecondary, marginTop: spacing.sm }]}>
        {over
          ? t('spendToday.overHint', { limit: formatCurrency(limit) })
          : t('spendToday.hint', {
              remaining: formatCurrency(a.remaining),
              days: a.daysLeft,
              limit: formatCurrency(limit),
            })}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card:  {},
  row:   { flexDirection: 'row', alignItems: 'center' },
  flex:  { flex: 1, minWidth: 0, marginRight: 8 },
  icon:  { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill:  { height: '100%', borderRadius: 4 },
});
