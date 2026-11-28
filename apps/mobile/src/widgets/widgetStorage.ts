import { File, Paths } from 'expo-file-system';
import { Category } from '@expense-tracker/shared';

export interface WidgetCategoryItem {
  id: string;
  name: string;
  subCategoryId?: string;
}

export interface WidgetDraftState {
  mode: 'expense' | 'saved';
  amountStr: string;
  categoryIndex: number;
  categories: WidgetCategoryItem[];
  statusMessage?: string | null;
  statusType?: 'success' | 'error' | null;
}

const DEFAULT_STATE: WidgetDraftState = {
  mode: 'expense',
  amountStr: '',
  categoryIndex: 0,
  categories: [],
  statusMessage: null,
  statusType: null,
};

let memoryDraft: WidgetDraftState | null = null;

function getStateFile() {
  return new File(Paths.document, 'finledger-widget-state.json');
}

export async function loadWidgetState(): Promise<WidgetDraftState> {
  if (memoryDraft) {
    return memoryDraft;
  }
  try {
    const file = getStateFile();
    if (file.exists) {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      memoryDraft = { ...DEFAULT_STATE, ...parsed };
      return memoryDraft!;
    }
  } catch {
    // Fall back to default
  }
  memoryDraft = { ...DEFAULT_STATE };
  return memoryDraft;
}

export async function saveWidgetState(state: WidgetDraftState): Promise<void> {
  memoryDraft = state;
  try {
    const file = getStateFile();
    file.write(JSON.stringify(state));
  } catch {
    // Keep in-memory state if storage unavailable
  }
}

export async function clearWidgetState(): Promise<void> {
  memoryDraft = { ...DEFAULT_STATE };
  try {
    const file = getStateFile();
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function syncWidgetCategories(cats: Category[]): Promise<WidgetCategoryItem[]> {
  const mapped: WidgetCategoryItem[] = cats.map((cat) => {
    const subs = cat.subCategories || [];
    const general = subs.find((s) => s.name.toLowerCase() === 'general');
    return {
      id: cat.id,
      name: cat.name,
      subCategoryId: general?.id || subs[0]?.id,
    };
  });

  if (mapped.length > 0) {
    const current = await loadWidgetState();
    const nextIndex = current.categoryIndex >= mapped.length ? 0 : current.categoryIndex;
    await saveWidgetState({
      ...current,
      categories: mapped,
      categoryIndex: nextIndex,
    });
  }
  return mapped;
}
