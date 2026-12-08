/** Mantém o widget da tela inicial com o resultado do mês atual. */
import { Platform } from 'react-native';
import { DeviceService } from './DeviceService';
import { formatCurrency } from '../utils/currency';
import { formatMonthYear } from '../utils/date';
import i18n from '../i18n/config';

export const WidgetService = {
  async update(summary: { income: number; expense: number }, month: Date = new Date()): Promise<void> {
    if (Platform.OS !== 'android') return;
    await DeviceService.updateWidget({
      title:    i18n.t('widget.title', { month: formatMonthYear(month) }),
      balance:  formatCurrency(summary.income - summary.expense),
      income:   `↑ ${formatCurrency(summary.income)}`,
      expense:  `↓ ${formatCurrency(summary.expense)}`,
      addLabel: i18n.t('widget.add'),
    });
  },
};
