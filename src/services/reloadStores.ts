import { useAccountStore } from '../store/accountStore';
import { useBillStore } from '../store/billStore';
import { useBudgetStore } from '../store/budgetStore';
import { useCategoryStore } from '../store/categoryStore';
import { useGoalStore } from '../store/goalStore';
import { useReviewStore } from '../store/reviewStore';
import { useSettingsStore } from '../store/settingsStore';
import { useTransactionStore } from '../store/transactionStore';

/** Relê tudo do armazenamento depois que os dados foram trocados por inteiro. */
export async function reloadStores(): Promise<void> {
  const now = new Date();
  await useSettingsStore.getState().loadSettings();
  await Promise.all([
    useAccountStore.getState().loadAccounts(),
    useCategoryStore.getState().loadCategories(),
    useTransactionStore.getState().loadByMonth(now.getFullYear(), now.getMonth() + 1),
    useTransactionStore.getState().loadMonthlyTotals(),
    useBudgetStore.getState().loadBudgets(),
    useGoalStore.getState().loadGoals(),
    useBillStore.getState().loadBills(),
    useReviewStore.getState().loadPendingReviews(),
    useReviewStore.getState().loadUnrecognized(),
  ]);
}
