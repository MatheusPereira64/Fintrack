// ─── Tipos base do domínio financeiro ─────────────────────────────────────────
// Migrados e adaptados do shared/schema.ts (PostgreSQL/Drizzle) para SQLite local

export type AccountType = 'checking' | 'savings' | 'credit_card' | 'investment' | 'wallet';

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  /** Saldo pelas transações. No cartão é a dívida com sinal negativo (-500 = deve 500). */
  balance: number;
  informedBalance?: number;
  /** Taxa de rendimento mensal em % a.m. (ex.: 0.5 = 0,5%). Usado em poupança/investimentos. */
  monthlyYieldRate?: number | null;
  /** Limite total do cartão (manual). */
  limit?: number;
  /**
   * Fatura em aberto: informada pela pessoa e movida pelas compras e pagamentos
   * lançados no cartão. Negativa quando se pagou a mais; null se não acompanhada.
   */
  invoiceAmount?: number | null;
  /** Compras no cartão depois do último fechamento (entram só na próxima fatura). */
  openCycleCharges?: number;
  /** Dia do mês de fechamento da fatura (1–31). */
  closingDay?: number | null;
  /** Dia do mês de vencimento da fatura (1–31). */
  dueDay?: number | null;
  color: string;
  bankName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InsertAccount {
  name: string;
  type: AccountType;
  balance: number;
  informedBalance?: number;
  monthlyYieldRate?: number | null;
  limit?: number;
  invoiceAmount?: number | null;
  closingDay?: number | null;
  dueDay?: number | null;
  color: string;
  bankName?: string;
}

// ─── Categorias ────────────────────────────────────────────────────────────────

export interface Category {
  id: number;
  name: string;
  color: string;
  icon?: string;
  isSystem: boolean;
}

export interface InsertCategory {
  name: string;
  color: string;
  icon?: string;
  isSystem?: boolean;
}

// ─── Subcategorias ─────────────────────────────────────────────────────────────

export interface Subcategory {
  id: number;
  categoryId: number;
  name: string;
}

// ─── Tags ──────────────────────────────────────────────────────────────────────

export interface Tag {
  id: number;
  name: string;
  color: string;
}

// ─── Centros de Custo ──────────────────────────────────────────────────────────

export interface CostCenter {
  id: number;
  name: string;
  color: string;
}

// ─── Transações ────────────────────────────────────────────────────────────────

/** adjustment: conciliação de saldo; mexe no saldo, mas não conta como receita nem despesa. */
export type TransactionType = 'income' | 'expense' | 'transfer' | 'adjustment';

export interface Transaction {
  id: number;
  accountId: number;
  categoryId?: number;
  costCenterId?: number;
  date: string;
  amount: number;        // positivo = receita, negativo = despesa
  description: string;
  type: TransactionType;
  isRecurring: boolean;
  /** Dia do mês em que a recorrência vence, mesmo que um mês curto a adiante. */
  recurringDay?: number | null;
  /** Parcela atual (ex.: 3 de 12 → 3). */
  installmentCurrent?: number | null;
  /** Total de parcelas (ex.: 3 de 12 → 12). */
  installmentTotal?: number | null;
  tags?: string[];
  bankName?: string;
  sourceNotification?: string;
  /** Lado oposto de uma transferência entre contas. */
  transferPeerId?: number | null;
  createdAt: string;
}

export interface InsertTransaction {
  accountId: number;
  categoryId?: number;
  costCenterId?: number;
  date: string;
  amount: number;
  description: string;
  type: TransactionType;
  isRecurring?: boolean;
  recurringDay?: number | null;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
  tags?: string[];
  bankName?: string;
  sourceNotification?: string;
}

// ─── Orçamentos ────────────────────────────────────────────────────────────────

export type BudgetPeriod = 'monthly' | 'yearly';

export interface Budget {
  id: number;
  categoryId?: number;
  amount: number;
  period: BudgetPeriod;
  startDate: string;
  endDate?: string;
}

export interface InsertBudget {
  categoryId?: number;
  amount: number;
  period: BudgetPeriod;
  startDate: string;
  endDate?: string;
}

// ─── Notificações internas ─────────────────────────────────────────────────────

export type NotificationType =
  | 'budget_alert'
  | 'goal_milestone'
  | 'unusual_spending'
  | 'transaction_auto'
  | 'info';

export type NotificationSeverity = 'info' | 'warning' | 'critical';

export interface AppNotification {
  id: number;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  metadata?: string;   // JSON serializado
  createdAt: string;
}

export interface InsertAppNotification {
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

// ─── Insights ──────────────────────────────────────────────────────────────────

export type InsightType = 'spending_pattern' | 'savings_opportunity' | 'anomaly';

export interface Insight {
  id: number;
  type: InsightType;
  title: string;
  description: string;
  severity: NotificationSeverity;
  metadata?: string;  // JSON serializado
  createdAt: string;
}

// ─── Pagamentos agendados ──────────────────────────────────────────────────────

export type RecurringInterval = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface UpcomingPayment {
  id: number;
  title: string;
  amount: number;
  dueDate: string;
  isPaid: boolean;
  recurringInterval?: RecurringInterval;
  categoryId?: number;
  accountId?: number;
}

export interface InsertUpcomingPayment {
  title: string;
  amount: number;
  dueDate: string;
  isPaid?: boolean;
  recurringInterval?: RecurringInterval;
  categoryId?: number;
  accountId?: number;
}

// ─── Metas ─────────────────────────────────────────────────────────────────────

export type GoalCategory =
  | 'emergency'
  | 'travel'
  | 'purchase'
  | 'custom'
  | 'education'
  | 'health'
  | 'house'
  | 'wedding'
  | 'car'
  | 'electronics';

export interface Goal {
  id: number;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string;
  category: GoalCategory;
  icon?: string;
  color: string;
  /** Quanto a pessoa pretende guardar por mês. */
  monthlyContribution?: number | null;
  createdAt: string;
}

export interface InsertGoal {
  title: string;
  targetAmount: number;
  currentAmount?: number;
  deadline?: string;
  category: GoalCategory;
  icon?: string;
  color?: string;
  monthlyContribution?: number | null;
}

// ─── Configurações do usuário ──────────────────────────────────────────────────

export type AppTheme = 'light' | 'dark' | 'system';
export type AppCurrency = 'BRL' | 'USD' | 'EUR';
export type AppLanguage = 'pt-BR' | 'en' | 'es';

export interface UserSettings {
  theme: AppTheme;
  currency: AppCurrency;
  language: AppLanguage;
  monthlyIncome?: number;
  budgetLimit?: number;
  onboardingCompleted: boolean;
  notificationPermissionGranted: boolean;
  biometricEnabled: boolean;
  /** Lembrete de vencimento da fatura dos cartões. */
  billRemindersEnabled?: boolean;
  userName?: string;
}

// ─── Tipos do parser de notificações ──────────────────────────────────────────

export interface ParsedTransaction {
  type: TransactionType;
  category: string;
  amount: number;
  description: string;
  bankName: string;
  rawTitle: string;
  rawBody: string;
  installmentCurrent?: number;
  installmentTotal?: number;
}

export interface BankParser {
  parse(title: string, body: string, packageName: string): ParsedTransaction | null;
}

export interface BankConfig {
  name: string;
  parser: BankParser;
  packageNames: string[];
  primaryColor: string;
}

// ─── Fila de revisão de notificações ──────────────────────────────────────────

export type PendingReviewStatus = 'pending' | 'accepted' | 'ignored';

export interface PendingReview {
  id: number;
  packageName: string;
  title: string;
  body: string;
  subText?: string;
  notificationTs: number;
  proposedType: TransactionType;
  proposedCategory: string;
  proposedAmount: number;
  proposedDescription: string;
  proposedBankName: string;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
  status: PendingReviewStatus;
  createdAt: string;
}

export interface InsertPendingReview {
  packageName: string;
  title: string;
  body: string;
  subText?: string;
  notificationTs: number;
  proposedType: TransactionType;
  proposedCategory: string;
  proposedAmount: number;
  proposedDescription: string;
  proposedBankName: string;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
}

// ─── Inbox de notificações não reconhecidas ───────────────────────────────────

export type UnrecognizedStatus = 'open' | 'taught' | 'dismissed';

export interface UnrecognizedNotification {
  id: number;
  packageName: string;
  title: string;
  body: string;
  subText?: string;
  notificationTs: number;
  status: UnrecognizedStatus;
  createdAt: string;
}

export interface InsertUnrecognizedNotification {
  packageName: string;
  title: string;
  body: string;
  subText?: string;
  notificationTs: number;
}

// ─── Padrões ensinados pelo usuário ───────────────────────────────────────────

export interface TaughtPattern {
  id: number;
  packageName: string;
  name?: string;
  matchSnippet?: string;
  matchRegex?: string;
  transactionType: TransactionType;
  category: string;
  descriptionTemplate?: string;
  bankName?: string;
  isActive: boolean;
  createdAt: string;
}

export interface InsertTaughtPattern {
  packageName: string;
  name?: string;
  matchSnippet?: string;
  matchRegex?: string;
  transactionType: TransactionType;
  category: string;
  descriptionTemplate?: string;
  bankName?: string;
}

// ─── Tipagem para navegação ────────────────────────────────────────────────────

export type RootStackParamList = {
  Auth: undefined;
  App: undefined;
};

export type AuthStackParamList = {
  Onboarding: undefined;
  Login: undefined;
  Register: undefined;
};

export type AppTabParamList = {
  Dashboard: undefined;
  Transactions: undefined;
  Accounts: undefined;
  More: undefined;
};

export type TransactionStackParamList = {
  TransactionsList: undefined;
  TransactionDetail: { transactionId: number };
  AddTransaction: undefined;
};

export type AccountsStackParamList = {
  AccountsList: undefined;
  AccountDetail: { accountId: number };
  AddAccount: undefined;
};

export type MoreStackParamList = {
  MoreMenu: undefined;
  Goals: undefined;
  Budget: undefined;
  Insights: undefined;
  Notifications: undefined;
  ReviewQueue: undefined;
  ReviewDetail: { reviewId: number };
  UnrecognizedInbox: undefined;
  TeachPattern: { unrecognizedId: number };
  Settings: undefined;
  Preferences: undefined;
  Export: undefined;
};
