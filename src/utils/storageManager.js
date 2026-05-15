// Storage Manager - Handle in-memory storage (Local Storage removed as per request)

const STORAGE_KEYS = {
  USERS: 'pcb_users',
  CREDITS: 'pcb_credits',
  EXPENSES: 'pcb_expenses',
  SETTINGS: 'pcb_settings',
  AUTH_USER: 'pcb_authUser'
};

// In-memory storage object
let memoryStorage = {};

// Initialize default data
const DEFAULT_SETTINGS = {
  groupHeads: [],
  paymentModes: [],
  lastSerialNumber: 0
};

const DEFAULT_CREDITS = [];
const DEFAULT_EXPENSES = [];

// Initialize storage with defaults
export const initializeStorage = () => {
  if (!memoryStorage[STORAGE_KEYS.USERS]) {
    memoryStorage[STORAGE_KEYS.USERS] = JSON.stringify(DEFAULT_USERS);
  }
  if (!memoryStorage[STORAGE_KEYS.SETTINGS]) {
    memoryStorage[STORAGE_KEYS.SETTINGS] = JSON.stringify(DEFAULT_SETTINGS);
  }
  if (!memoryStorage[STORAGE_KEYS.CREDITS]) {
    memoryStorage[STORAGE_KEYS.CREDITS] = JSON.stringify(DEFAULT_CREDITS);
  }
  if (!memoryStorage[STORAGE_KEYS.EXPENSES]) {
    memoryStorage[STORAGE_KEYS.EXPENSES] = JSON.stringify(DEFAULT_EXPENSES);
  }
};

// Get data from storage
export const getFromStorage = (key) => {
  const data = memoryStorage[key];
  return data ? JSON.parse(data) : null;
};

// Save data to storage
export const saveToStorage = (key, data) => {
  memoryStorage[key] = JSON.stringify(data);
};

// Credits operations
export const getCredits = () => {
  return getFromStorage(STORAGE_KEYS.CREDITS) || [];
};
export const saveCredits = (credits) => saveToStorage(STORAGE_KEYS.CREDITS, credits);
export const saveCredit = (credit) => {
  const credits = getCredits();
  credits.push(credit);
  saveCredits(credits);
};
export const getCreditById = (id) => {
  const credits = getCredits();
  return credits.find(c => c.id === id);
};
export const updateCredit = (updated) => {
  const credits = getCredits();
  const index = credits.findIndex(c => c.id === updated.id);
  if (index !== -1) {
    credits[index] = updated;
    saveCredits(credits);
  }
};

// Expenses operations
export const getExpenses = () => {
  return getFromStorage(STORAGE_KEYS.EXPENSES) || [];
};
export const saveExpenses = (expenses) => saveToStorage(STORAGE_KEYS.EXPENSES, expenses);
export const saveExpense = (expense) => {
  const expenses = getExpenses();
  expenses.push(expense);
  saveExpenses(expenses);
};
export const getExpenseById = (id) => {
  const expenses = getExpenses();
  return expenses.find(e => e.id === id);
};
export const updateExpense = (updated) => {
  const expenses = getExpenses();
  const index = expenses.findIndex(e => e.id === updated.id);
  if (index !== -1) {
    expenses[index] = updated;
    saveExpenses(expenses);
  }
};

// Settings operations
export const getSettings = () => getFromStorage(STORAGE_KEYS.SETTINGS) || DEFAULT_SETTINGS;
export const saveSettings = (settings) => saveToStorage(STORAGE_KEYS.SETTINGS, settings);

// Auth operations
export const getAuthUser = () => getFromStorage(STORAGE_KEYS.AUTH_USER);
export const saveAuthUser = (user) => saveToStorage(STORAGE_KEYS.AUTH_USER, user);
export const clearAuthUser = () => {
  delete memoryStorage[STORAGE_KEYS.AUTH_USER];
};

// Export keys
export { STORAGE_KEYS };
