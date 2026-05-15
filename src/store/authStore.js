import { create } from 'zustand';
import { fetchSheetData } from '../utils/api';

const useAuthStore = create((set) => ({
  user: null,
  isAuthenticated: false,
  loading: false,
  isInitialized: false, // New state to track if we've checked localStorage
  error: null,
  
  login: async (userId, password) => {
    set({ loading: true, error: null });
    try {
      const sheetName = import.meta.env.VITE_LOGIN_SHEET || 'Login';
      const data = await fetchSheetData(sheetName);
      
      const userRow = data.slice(1).find(row => 
        String(row[3]).trim() === String(userId).trim() && 
        String(row[4]).trim() === String(password).trim()
      );

      if (userRow) {
        const userData = {
          id: userRow[3],
          name: userRow[2] || userRow[3],
          role: String(userRow[7] || 'USER').toUpperCase(),
        };
        
        localStorage.setItem('auth_user', JSON.stringify(userData));
        
        set({
          user: userData,
          isAuthenticated: true,
          loading: false,
          isInitialized: true
        });
        return { success: true };
      } else {
        set({ loading: false, error: 'Invalid User ID or Password' });
        return { success: false, message: 'Invalid User ID or Password' };
      }
    } catch (error) {
      console.error('Login Error:', error);
      set({ loading: false, error: 'Server error. Please try again.' });
      return { success: false, message: 'Server error. Please try again.' };
    }
  },
  
  logout: () => {
    localStorage.removeItem('auth_user');
    set({
      user: null,
      isAuthenticated: false,
      error: null
    });
  },
  
  initializeAuth: () => {
    const savedUser = localStorage.getItem('auth_user');
    if (savedUser) {
      try {
        const userData = JSON.parse(savedUser);
        set({
          user: userData,
          isAuthenticated: true,
          isInitialized: true
        });
      } catch (e) {
        localStorage.removeItem('auth_user');
        set({ user: null, isAuthenticated: false, isInitialized: true });
      }
    } else {
      set({ user: null, isAuthenticated: false, isInitialized: true });
    }
  }
}));

export { useAuthStore };
