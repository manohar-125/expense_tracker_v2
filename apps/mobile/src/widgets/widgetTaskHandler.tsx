import React from 'react';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import type { Category } from '@expense-tracker/shared';
import { fetchFromApi, clearApiCache } from '../services/api';
import { QuickAddWidget } from './QuickAddWidget';
import {
  loadWidgetState,
  saveWidgetState,
  clearWidgetState,
  syncWidgetCategories,
  type WidgetDraftState,
} from './widgetStorage';

async function ensureCategories(state: WidgetDraftState): Promise<WidgetDraftState> {
  if (state.categories.length > 0) return state;
  try {
    const cats = await fetchFromApi<Category[]>('/categories', {
      skipCache: true,
      timeoutMs: 8000,
    });
    const mapped = await syncWidgetCategories(cats);
    return { ...state, categories: mapped, categoryIndex: 0 };
  } catch {
    return state;
  }
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetInfo.widgetName !== 'QuickAddWidget') return;

  let state = await loadWidgetState();

  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      state = await ensureCategories(state);
      props.renderWidget(<QuickAddWidget state={state} />);
      return;
    }

    case 'WIDGET_DELETED': {
      await clearWidgetState();
      return;
    }

    case 'WIDGET_CLICK': {
      const action = props.clickAction;
      const data = props.clickActionData as Record<string, any> | undefined;

      if (action === 'SET_MODE') {
        const nextMode = data?.mode === 'saved' ? 'saved' : 'expense';
        state = { ...state, mode: nextMode, statusMessage: null, statusType: null };
        await saveWidgetState(state);
        props.renderWidget(<QuickAddWidget state={state} />);
        return;
      }

      if (action === 'CYCLE_CATEGORY') {
        state = await ensureCategories(state);
        const total = state.categories.length;
        const nextIdx = total > 0 ? (state.categoryIndex + 1) % total : 0;
        state = { ...state, categoryIndex: nextIdx, statusMessage: null, statusType: null };
        await saveWidgetState(state);
        props.renderWidget(<QuickAddWidget state={state} />);
        return;
      }

      if (action === 'KEY_DIGIT') {
        const digit = String(data?.digit ?? '');
        if (!/^[0-9]$/.test(digit)) return;
        const nextAmount =
          state.amountStr === '0'
            ? digit
            : state.amountStr.length < 7
              ? `${state.amountStr}${digit}`
              : state.amountStr;
        state = { ...state, amountStr: nextAmount, statusMessage: null, statusType: null };
        await saveWidgetState(state);
        props.renderWidget(<QuickAddWidget state={state} />);
        return;
      }

      if (action === 'BACKSPACE') {
        const nextAmount = state.amountStr.slice(0, -1);
        state = { ...state, amountStr: nextAmount, statusMessage: null, statusType: null };
        await saveWidgetState(state);
        props.renderWidget(<QuickAddWidget state={state} />);
        return;
      }

      if (action === 'CLEAR') {
        state = { ...state, amountStr: '', statusMessage: null, statusType: null };
        await saveWidgetState(state);
        props.renderWidget(<QuickAddWidget state={state} />);
        return;
      }

      if (action === 'ADD_PRESET') {
        const addVal = Number(data?.value || 0);
        const current = Number(state.amountStr || 0);
        const nextTotal = Math.min(9999999, Math.max(0, Math.round(current + addVal)));
        state = {
          ...state,
          amountStr: nextTotal > 0 ? String(nextTotal) : '',
          statusMessage: null,
          statusType: null,
        };
        await saveWidgetState(state);
        props.renderWidget(<QuickAddWidget state={state} />);
        return;
      }

      if (action === 'SAVE_ENTRY') {
        const amount = Number(state.amountStr || 0);
        if (!amount || amount <= 0) {
          state = { ...state, statusMessage: 'Enter an amount first', statusType: 'error' };
          await saveWidgetState(state);
          props.renderWidget(<QuickAddWidget state={state} />);
          return;
        }

        state = await ensureCategories(state);
        const activeCat =
          state.categories.length > 0
            ? state.categories[state.categoryIndex % state.categories.length]
            : null;

        if (!activeCat) {
          state = { ...state, statusMessage: 'Offline: categories not synced', statusType: 'error' };
          await saveWidgetState(state);
          props.renderWidget(<QuickAddWidget state={state} />);
          return;
        }

        try {
          const today = new Date();
          const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

          let res: any;
          if (state.mode === 'expense') {
            res = await fetchFromApi('/expenses', {
              method: 'POST',
              timeoutMs: 15000,
              body: JSON.stringify({
                expenseDate: localDate,
                categoryId: activeCat.id,
                subCategoryId: activeCat.subCategoryId || undefined,
                amount,
                description: activeCat.name,
                paymentMethod: 'UPI / GPay / PhonePe',
              }),
            });
          } else {
            res = await fetchFromApi('/savings', {
              method: 'POST',
              timeoutMs: 15000,
              body: JSON.stringify({
                amount,
                title: `Quick Save (${activeCat.name})`,
                temptationSource: 'Quick Widget',
                categoryId: activeCat.id,
                subCategoryId: activeCat.subCategoryId || undefined,
              }),
            });
          }

          clearApiCache();
          state = {
            ...state,
            amountStr: '',
            statusMessage: res?.queued
              ? `✓ Queued ₹${amount.toLocaleString('en-IN')}`
              : `✓ Saved ₹${amount.toLocaleString('en-IN')}`,
            statusType: 'success',
          };
          await saveWidgetState(state);
          props.renderWidget(<QuickAddWidget state={state} />);
        } catch (err: any) {
          state = {
            ...state,
            statusMessage: err?.message ? String(err.message).slice(0, 32) : 'Save failed, retry',
            statusType: 'error',
          };
          await saveWidgetState(state);
          props.renderWidget(<QuickAddWidget state={state} />);
        }
      }
    }
  }
}
