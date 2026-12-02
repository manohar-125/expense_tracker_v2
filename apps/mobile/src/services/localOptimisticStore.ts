interface CacheEntryLike {
  data: any;
  timestamp: number;
}

function getLocalMonthNow(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getLocalDateNow(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getMonthFromDate(dateStr?: string): string {
  if (dateStr && dateStr.length >= 7) {
    return dateStr.slice(0, 7);
  }
  return getLocalMonthNow();
}

function parseQueryParams(endpoint: string): { path: string; params: URLSearchParams } {
  const [path, qs] = endpoint.split('?');
  return { path, params: new URLSearchParams(qs || '') };
}

function roundCurrency(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Applies a queued mutation optimistically to cached GET responses so the UI
 * reflects local changes immediately while Render is cold-starting or offline.
 */
export function applyOptimisticMutationToCache(
  cache: Map<string, CacheEntryLike>,
  endpoint: string,
  method: string,
  rawBody?: string,
  tempId?: string,
): boolean {
  let body: any = {};
  if (rawBody) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      body = {};
    }
  }

  const upperMethod = method.toUpperCase();
  const now = Date.now();
  let mutated = false;

  // Lookup cached categories to enrich optimistic expense/saving entries
  const cachedCategories: any[] = cache.get('GET:/categories')?.data || [];

  // 1. Expenses: POST /expenses, PUT /expenses/:id, DELETE /expenses/:id
  if (endpoint === '/expenses' && upperMethod === 'POST') {
    const expMonth = getMonthFromDate(body.expenseDate);
    const cat = cachedCategories.find((c) => c.id === body.categoryId);
    const sub = cat?.subCategories?.find((s: any) => s.id === body.subCategoryId);
    const newExpense = {
      id: tempId || `pending_${now}`,
      expenseDate: body.expenseDate || getLocalDateNow(),
      categoryId: body.categoryId,
      subCategoryId: body.subCategoryId || sub?.id || null,
      amount: roundCurrency(Number(body.amount) || 0),
      description: body.description || cat?.name || 'Expense',
      vendorId: body.vendorId || null,
      paymentMethod: body.paymentMethod || 'UPI / GPay / PhonePe',
      paymentStatus: body.paymentStatus || 'Paid',
      billNumber: body.billNumber || null,
      notes: body.notes || null,
      categoryName: cat?.name || 'Expense',
      categoryIcon: cat?.icon || 'folder',
      categoryColor: cat?.color || '#6F4E37',
      subCategoryName: sub?.name || 'General',
      _queuedOffline: true,
    };

    for (const [key, entry] of cache.entries()) {
      if (!key.startsWith('GET:/expenses')) continue;
      const ep = key.slice(4);
      const { path, params } = parseQueryParams(ep);

      if (path === '/expenses' && Array.isArray(entry.data)) {
        const qMonth = params.get('month');
        const qCat = params.get('categoryId');
        const qSub = params.get('subCategoryId');
        const matches =
          (!qMonth || newExpense.expenseDate.startsWith(qMonth)) &&
          (!qCat || newExpense.categoryId === qCat) &&
          (!qSub || newExpense.subCategoryId === qSub);
        if (matches) {
          cache.set(key, { data: [newExpense, ...entry.data], timestamp: now });
          mutated = true;
        }
      } else if (path === '/expenses/summary' && entry.data) {
        const qMonth = params.get('month') || getLocalMonthNow();
        if (qMonth === expMonth) {
          const prev = entry.data;
          const totalAmount = roundCurrency((prev.totalAmount || 0) + newExpense.amount);
          const monthlyBudget = prev.monthlyBudget ?? 50000;
          cache.set(key, {
            data: {
              ...prev,
              totalAmount,
              count: (prev.count || 0) + 1,
              budgetRemaining:
                monthlyBudget > 0 ? roundCurrency(Math.max(0, monthlyBudget - totalAmount)) : 0,
              budgetSpentPercent:
                monthlyBudget > 0 ? Math.min(100, Math.round((totalAmount / monthlyBudget) * 100)) : 0,
            },
            timestamp: now,
          });
          mutated = true;
        }
      }
    }
    return mutated;
  }

  if (endpoint.startsWith('/expenses/') && (upperMethod === 'PUT' || upperMethod === 'DELETE')) {
    const id = endpoint.slice('/expenses/'.length);
    for (const [key, entry] of cache.entries()) {
      if (!key.startsWith('GET:/expenses')) continue;
      const ep = key.slice(4);
      const { path } = parseQueryParams(ep);

      if (path === '/expenses' && Array.isArray(entry.data)) {
        const nextList =
          upperMethod === 'DELETE'
            ? entry.data.filter((e: any) => e.id !== id)
            : entry.data.map((e: any) => (e.id === id ? { ...e, ...body } : e));
        cache.set(key, { data: nextList, timestamp: now });
        mutated = true;
      } else if (path === `/expenses/${id}` && entry.data) {
        if (upperMethod === 'DELETE') {
          cache.delete(key);
        } else {
          cache.set(key, { data: { ...entry.data, ...body }, timestamp: now });
        }
        mutated = true;
      }
    }
    return mutated;
  }

  // 2. Savings: POST /savings, DELETE /savings/:id
  if (endpoint === '/savings' && upperMethod === 'POST') {
    const savedAt = body.savedAt || new Date().toISOString();
    const savMonth = getMonthFromDate(savedAt);
    const cat = cachedCategories.find((c) => c.id === body.categoryId);
    const sub = cat?.subCategories?.find((s: any) => s.id === body.subCategoryId);
    const newSaving = {
      id: tempId || `pending_${now}`,
      amount: roundCurrency(Number(body.amount) || 0),
      title: body.title || 'Mindful Save',
      temptationSource: body.temptationSource || 'Impulse Resisted',
      categoryId: body.categoryId,
      subCategoryId: body.subCategoryId || null,
      savedAt,
      notes: body.notes || null,
      category: cat ? { id: cat.id, name: cat.name, icon: cat.icon, color: cat.color } : undefined,
      subCategory: sub ? { id: sub.id, name: sub.name } : null,
      _queuedOffline: true,
    };

    for (const [key, entry] of cache.entries()) {
      if (key.startsWith('GET:/savings')) {
        const { path, params } = parseQueryParams(key.slice(4));
        if (path === '/savings' && Array.isArray(entry.data)) {
          const qMonth = params.get('month');
          if (!qMonth || savedAt.startsWith(qMonth)) {
            cache.set(key, { data: [newSaving, ...entry.data], timestamp: now });
            mutated = true;
          }
        } else if (path === '/savings/stats' && entry.data) {
          const qMonth = params.get('month') || getLocalMonthNow();
          if (qMonth === savMonth) {
            cache.set(key, {
              data: {
                ...entry.data,
                totalSaved: roundCurrency((entry.data.totalSaved || 0) + newSaving.amount),
                count: (entry.data.count || 0) + 1,
                recent: [newSaving, ...(entry.data.recent || [])].slice(0, 5),
              },
              timestamp: now,
            });
            mutated = true;
          }
        }
      } else if (key.startsWith('GET:/expenses/summary') && entry.data?.savings) {
        const { params } = parseQueryParams(key.slice(4));
        const qMonth = params.get('month') || getLocalMonthNow();
        if (qMonth === savMonth) {
          const prevSav = entry.data.savings;
          cache.set(key, {
            data: {
              ...entry.data,
              savings: {
                ...prevSav,
                totalSaved: roundCurrency((prevSav.totalSaved || 0) + newSaving.amount),
                savingsCount: (prevSav.savingsCount || 0) + 1,
                recent: [newSaving, ...(prevSav.recent || [])].slice(0, 5),
              },
            },
            timestamp: now,
          });
          mutated = true;
        }
      }
    }
    return mutated;
  }

  if (endpoint.startsWith('/savings/') && (upperMethod === 'DELETE' || upperMethod === 'PUT' || upperMethod === 'PATCH')) {
    const id = endpoint.slice('/savings/'.length);
    for (const [key, entry] of cache.entries()) {
      if (!key.startsWith('GET:/savings')) continue;
      const { path } = parseQueryParams(key.slice(4));
      if (path === '/savings' && Array.isArray(entry.data)) {
        const nextList =
          upperMethod === 'DELETE'
            ? entry.data.filter((s: any) => s.id !== id)
            : entry.data.map((s: any) => (s.id === id ? { ...s, ...body } : s));
        cache.set(key, { data: nextList, timestamp: now });
        mutated = true;
      } else if (path === '/savings/stats' && entry.data && upperMethod === 'DELETE') {
        cache.set(key, {
          data: {
            ...entry.data,
            recent: (entry.data.recent || []).filter((s: any) => s.id !== id),
          },
          timestamp: now,
        });
        mutated = true;
      }
    }
    return mutated;
  }

  // 3. Investments: POST /investments, PUT /investments/:id, DELETE /investments/:id
  if (endpoint === '/investments' && upperMethod === 'POST') {
    const investedAmount = roundCurrency(Number(body.investedAmount) || 0);
    const currentValue =
      body.currentValue !== undefined && body.currentValue !== null
        ? roundCurrency(Number(body.currentValue))
        : investedAmount;
    const newInv = {
      id: tempId || `pending_${now}`,
      assetType: (body.assetType || 'STOCK').toUpperCase(),
      platformName: body.platformName || 'Direct',
      planName: body.planName || 'Investment',
      investedAmount,
      currentValue,
      interestOrRate:
        body.interestOrRate !== undefined && body.interestOrRate !== null
          ? Number(body.interestOrRate)
          : null,
      unitLabel: body.unitLabel || null,
      investedDate: body.investedDate || getLocalDateNow(),
      maturityDate: body.maturityDate || null,
      notes: body.notes || null,
      _queuedOffline: true,
    };

    for (const [key, entry] of cache.entries()) {
      if (!key.startsWith('GET:/investments')) continue;
      const { path, params } = parseQueryParams(key.slice(4));
      if (path === '/investments' && Array.isArray(entry.data)) {
        const qType = params.get('assetType');
        if (!qType || qType === 'ALL' || qType.toUpperCase() === newInv.assetType) {
          cache.set(key, { data: [newInv, ...entry.data], timestamp: now });
          mutated = true;
        }
      } else if (path === '/investments/summary' && entry.data) {
        const prev = entry.data;
        const totalInvested = roundCurrency((prev.totalInvested || 0) + investedAmount);
        const totalCurrentValue = roundCurrency((prev.totalCurrentValue || 0) + currentValue);
        const totalGainLoss = roundCurrency(totalCurrentValue - totalInvested);
        const totalGainLossPercent =
          totalInvested > 0 ? Number(((totalGainLoss / totalInvested) * 100).toFixed(2)) : 0;
        cache.set(key, {
          data: {
            ...prev,
            totalInvested,
            totalCurrentValue,
            totalGainLoss,
            totalGainLossPercent,
          },
          timestamp: now,
        });
        mutated = true;
      }
    }
    return mutated;
  }

  if (endpoint.startsWith('/investments/') && (upperMethod === 'PUT' || upperMethod === 'DELETE')) {
    const id = endpoint.slice('/investments/'.length);
    for (const [key, entry] of cache.entries()) {
      if (!key.startsWith('GET:/investments')) continue;
      const { path } = parseQueryParams(key.slice(4));
      if (path === '/investments' && Array.isArray(entry.data)) {
        const nextList =
          upperMethod === 'DELETE'
            ? entry.data.filter((item: any) => item.id !== id)
            : entry.data.map((item: any) => (item.id === id ? { ...item, ...body } : item));
        cache.set(key, { data: nextList, timestamp: now });
        mutated = true;
      }
    }
    return mutated;
  }

  // 4. Budgets: POST /budgets
  if (endpoint === '/budgets' && upperMethod === 'POST' && body.month) {
    const parsedBudget = Number(body.totalBudget);
    const totalBudget =
      body.totalBudget !== undefined && body.totalBudget !== null && Number.isFinite(parsedBudget)
        ? Math.max(0, parsedBudget)
        : 50000;
    for (const [key, entry] of cache.entries()) {
      if (key.startsWith('GET:/budgets') && entry.data) {
        const { params } = parseQueryParams(key.slice(4));
        const qMonth = params.get('month') || getLocalMonthNow();
        if (qMonth === body.month) {
          cache.set(key, {
            data: {
              ...entry.data,
              totalBudget,
              rolloverUnused: Boolean(body.rolloverUnused),
            },
            timestamp: now,
          });
          mutated = true;
        }
      } else if (key.startsWith('GET:/expenses/summary') && entry.data) {
        const { params } = parseQueryParams(key.slice(4));
        const qMonth = params.get('month') || getLocalMonthNow();
        if (qMonth === body.month) {
          const totalSpent = entry.data.totalAmount || 0;
          cache.set(key, {
            data: {
              ...entry.data,
              monthlyBudget: totalBudget,
              budgetRemaining:
                totalBudget > 0 ? roundCurrency(Math.max(0, totalBudget - totalSpent)) : 0,
              budgetSpentPercent:
                totalBudget > 0 ? Math.min(100, Math.round((totalSpent / totalBudget) * 100)) : 0,
            },
            timestamp: now,
          });
          mutated = true;
        }
      }
    }
    return mutated;
  }

  return mutated;
}

export function replaceTempIdInCache(
  cache: Map<string, CacheEntryLike>,
  tempId: string,
  realId: string,
): boolean {
  if (!tempId || !realId || tempId === realId) return false;
  let updated = false;
  for (const [key, entry] of cache.entries()) {
    if (Array.isArray(entry.data)) {
      let rowChanged = false;
      const next = entry.data.map((row: any) => {
        if (row?.id === tempId) {
          rowChanged = true;
          return { ...row, id: realId, _queuedOffline: false };
        }
        return row;
      });
      if (rowChanged) {
        cache.set(key, { ...entry, data: next });
        updated = true;
      }
    } else if (entry.data && typeof entry.data === 'object') {
      if (entry.data.id === tempId) {
        cache.set(key, { ...entry, data: { ...entry.data, id: realId, _queuedOffline: false } });
        updated = true;
      }
    }
  }
  return updated;
}
