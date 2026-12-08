import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, Share } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../hooks/useTheme';
import { BottomSheet } from '../../../components/BottomSheet';
import { AppButton } from '../../../components/AppButton';
import { Logo } from '../../../components/Logo';
import { DeviceService } from '../../../services/DeviceService';
import { Logger } from '../../../services/LoggerService';
import { formatCurrency, formatPercent } from '../../../utils/currency';
import { formatMonthYear } from '../../../utils/date';
import { palette } from '../../../theme/colors';

interface CategoryTotal { name: string; total: number; color: string }

interface Props {
  visible:     boolean;
  onClose:     () => void;
  date:        Date;
  income:      number;
  expense:     number;
  categories:  CategoryTotal[];
}

const TOP_CATEGORIES = 4;

/** Resumo do mês num cartão que vira imagem para compartilhar. */
export function MonthSummarySheet({ visible, onClose, date, income, expense, categories }: Props) {
  const { t } = useTranslation();
  const { spacing, borderRadius, typography } = useTheme();
  const cardRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);

  const balance = income - expense;
  const month = formatMonthYear(date);
  const top = categories.slice(0, TOP_CATEGORIES);
  const savedRatio = income > 0 ? balance / income : null;

  const shareAsText = () => Share.share({
    message: [
      t('monthSummary.shareTitle', { month }),
      `${t('balanceCard.income')}: ${formatCurrency(income)}`,
      `${t('balanceCard.expense')}: ${formatCurrency(expense)}`,
      `${t('balanceCard.balance')}: ${formatCurrency(balance)}`,
      ...top.map(c => `• ${c.name}: ${formatCurrency(c.total)}`),
    ].join('\n'),
  });

  const handleShare = async () => {
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      await DeviceService.shareFile(uri.replace('file://', ''), 'image/png', t('monthSummary.shareTitle', { month }));
    } catch (e) {
      // Sem a imagem (ou sem o módulo nativo), compartilha o mesmo resumo em texto.
      Logger.warn('Summary', 'Falha ao gerar imagem do resumo', e);
      await shareAsText();
    } finally {
      setSharing(false);
    }
  };

  // O cartão usa cores fixas: a imagem fica igual no tema claro e no escuro.
  return (
    <BottomSheet
      visible={visible}
      title={t('monthSummary.title')}
      onClose={onClose}
      footer={
        <AppButton
          label={t('monthSummary.share')}
          icon="share"
          onPress={handleShare}
          loading={sharing}
          style={styles.flex}
          fullWidth
        />
      }
    >
      <View
        ref={cardRef}
        collapsable={false}
        style={[styles.card, { borderRadius: borderRadius['2xl'], padding: spacing.xl }]}
      >
        <View style={styles.brand}>
          <Logo size={28} />
          <Text style={[typography.styles.titleSmall, styles.brandText]}>FinTrack</Text>
        </View>
        <Text style={[typography.styles.labelLarge, styles.muted, { marginTop: spacing.lg }]}>
          {t('monthSummary.heading', { month })}
        </Text>
        <Text style={[typography.styles.displaySmall, { color: balance >= 0 ? palette.green400 : palette.red400, marginTop: 4 }]}>
          {formatCurrency(balance)}
        </Text>
        {savedRatio !== null && (
          <Text style={[typography.styles.bodySmall, styles.muted]}>
            {balance >= 0
              ? t('monthSummary.saved', { percent: formatPercent(savedRatio * 100, 0) })
              : t('monthSummary.overspent')}
          </Text>
        )}

        <View style={[styles.split, { marginTop: spacing.lg }]}>
          <View style={styles.flex}>
            <Text style={[typography.styles.caption, styles.muted]}>{t('balanceCard.income')}</Text>
            <Text style={[typography.styles.titleMedium, { color: palette.green400 }]}>{formatCurrency(income)}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={[typography.styles.caption, styles.muted]}>{t('balanceCard.expense')}</Text>
            <Text style={[typography.styles.titleMedium, { color: palette.red400 }]}>{formatCurrency(expense)}</Text>
          </View>
        </View>

        {top.length > 0 && (
          <View style={{ marginTop: spacing.lg }}>
            <Text style={[typography.styles.labelMedium, styles.muted, { marginBottom: spacing.sm }]}>
              {t('monthSummary.topCategories')}
            </Text>
            {top.map(c => (
              <View key={c.name} style={[styles.catRow, { marginBottom: 6 }]}>
                <View style={[styles.dot, { backgroundColor: c.color }]} />
                <Text style={[typography.styles.bodyMedium, styles.catName]} numberOfLines={1}>{c.name}</Text>
                <Text style={[typography.styles.bodyMedium, styles.catValue]}>{formatCurrency(c.total)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex:      { flex: 1 },
  card:      { backgroundColor: palette.purple900 },
  brand:     { flexDirection: 'row', alignItems: 'center' },
  brandText: { color: palette.white, marginLeft: 8 },
  muted:     { color: 'rgba(255,255,255,0.72)' },
  split:     { flexDirection: 'row', gap: 12 },
  catRow:    { flexDirection: 'row', alignItems: 'center' },
  dot:       { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  catName:   { color: palette.white, flex: 1 },
  catValue:  { color: palette.white },
});
