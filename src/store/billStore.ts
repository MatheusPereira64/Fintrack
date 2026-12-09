import { create } from 'zustand';
import { InsertUpcomingPayment, UpcomingPayment } from '../models/types';
import { BillRepository } from '../database/repositories/BillRepository';
import { useTransactionStore } from './transactionStore';
import { useAccountStore } from './accountStore';
import { nextDueDate, sortBills } from '../utils/bills';
import { toLocalISODate } from '../utils/date';

interface BillState {
  bills:     UpcomingPayment[];
  loaded:    boolean;
  loadBills: () => Promise<void>;
  addBill:   (data: InsertUpcomingPayment) => Promise<void>;
  updateBill:(id: number, data: Partial<InsertUpcomingPayment>) => Promise<void>;
  deleteBill:(id: number) => Promise<void>;
  /**
   * Lança a despesa na conta escolhida. Se a conta se repete, avança para o
   * próximo vencimento; senão, fica marcada como paga.
   */
  payBill:   (id: number, accountId: number) => Promise<void>;
}

export const useBillStore = create<BillState>((set, get) => ({
  bills:  [],
  loaded: false,

  loadBills: async () => {
    const bills = await BillRepository.findAll();
    set({ bills: sortBills(bills), loaded: true });
  },

  addBill: async (data) => {
    await BillRepository.insert(data);
    await get().loadBills();
  },

  updateBill: async (id, data) => {
    await BillRepository.update(id, data);
    await get().loadBills();
  },

  deleteBill: async (id) => {
    await BillRepository.delete(id);
    set(state => ({ bills: state.bills.filter(b => b.id !== id) }));
  },

  payBill: async (id, accountId) => {
    const bill = get().bills.find(b => b.id === id) ?? await BillRepository.findById(id);
    if (!bill) return;
    await useTransactionStore.getState().addTransaction({
      accountId,
      categoryId:  bill.categoryId,
      amount:      -Math.abs(bill.amount),
      description: bill.title,
      type:        'expense',
      date:        toLocalISODate(),
    });
    if (bill.recurringInterval) {
      await BillRepository.update(id, { dueDate: nextDueDate(bill.dueDate, bill.recurringInterval), accountId });
    } else {
      await BillRepository.update(id, { isPaid: true, accountId });
    }
    await Promise.all([get().loadBills(), useAccountStore.getState().loadAccounts()]);
  },
}));
