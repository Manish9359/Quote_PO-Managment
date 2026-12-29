import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { CartItem, QuotationRecord, AnalysisRecord } from '../api/types';
import { useToast } from './ToastContext';
import { useAuth } from './AuthContext';
import { auditApi } from '../api/endpoints';

interface CartContextType {
  items: CartItem[];
  addItem: (
    record: QuotationRecord | AnalysisRecord | any,
    itemType: 'quotation' | 'variant' | 'web',
    tagNo?: string,
    notes?: string
  ) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  totalItems: number;
  totalAmount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { success, info } = useToast();

  // Scoped storage key per authenticated user to prevent cart cross-contamination between users/admin
  const getStorageKey = useCallback((currentUser: typeof user) => {
    if (currentUser?.id) {
      return `qin_cart_user_${currentUser.id}`;
    }
    if (currentUser?.email) {
      return `qin_cart_user_${currentUser.email.toLowerCase().trim()}`;
    }
    return 'qin_cart_anonymous';
  }, []);

  const [currentKey, setCurrentKey] = useState<string>(() => getStorageKey(user));

  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const key = getStorageKey(user);
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // When user switches or logs in/out, load that specific user's private cart
  useEffect(() => {
    const nextKey = getStorageKey(user);
    setCurrentKey(nextKey);
    try {
      const saved = localStorage.getItem(nextKey);
      setItems(saved ? JSON.parse(saved) : []);
    } catch {
      setItems([]);
    }
  }, [user, getStorageKey]);

  // Persist items under the authenticated user's isolated key
  useEffect(() => {
    try {
      localStorage.setItem(currentKey, JSON.stringify(items));
    } catch {}
  }, [items, currentKey]);

  // Purge legacy shared global key to prevent cross-account leaks
  useEffect(() => {
    try {
      localStorage.removeItem('qin_selection_cart');
    } catch {}
  }, []);

  const addItem = (
    record: QuotationRecord | AnalysisRecord | any,
    itemType: 'quotation' | 'variant' | 'web',
    tagNo?: string,
    notes?: string
  ) => {
    const unitPrice = Number(
      record['Price INR'] ?? record['Unit Price'] ?? record.price ?? 0
    );
    const existingIndex = items.findIndex(
      i =>
        (i.record['Quote Ref'] && i.record['Quote Ref'] === record['Quote Ref'] && i.record['Make'] === record['Make']) ||
        (i.record.id && i.record.id === record.id)
    );

    if (existingIndex >= 0) {
      setItems(prev => {
        const next = [...prev];
        next[existingIndex].quantity += 1;
        next[existingIndex].totalPrice = next[existingIndex].quantity * next[existingIndex].unitPrice;
        return next;
      });
      info('Selection Updated', `Increased quantity for ${record['Instrument Type'] || record.Make || 'item'}`);
    } else {
      const newItem: CartItem = {
        id: 'cart-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        itemType,
        record,
        quantity: 1,
        unitPrice,
        totalPrice: unitPrice,
        tagNo: tagNo || record['Tag No.'] || '',
        notes,
        selectedAt: new Date().toISOString(),
      };
      setItems(prev => [newItem, ...prev]);
      success('Added to Selection', `${record['Make'] || ''} ${record['Instrument Type'] || 'Quotation'}`);

      // Log activity in background
      auditApi.logActivity({
        action: itemType === 'variant' ? 'ADD_ANALYSIS_VARIANT' : 'ADD_DATABASE_QUOTATION',
        detail: `Added ${record['Make'] || ''} ${record['Instrument Type'] || ''} (${record['Quote Ref'] || ''}) to selection`,
        selectedQuotation: record,
      });
    }
  };

  const removeItem = (id: string) => {
    setItems(prev => prev.filter(i => i.id !== id));
  };

  const updateQuantity = (id: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(id);
      return;
    }
    setItems(prev =>
      prev.map(item =>
        item.id === id
          ? { ...item, quantity, totalPrice: quantity * item.unitPrice }
          : item
      )
    );
  };

  const clearCart = () => {
    setItems([]);
  };

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalAmount = items.reduce((sum, i) => sum + i.totalPrice, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        totalItems,
        totalAmount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
