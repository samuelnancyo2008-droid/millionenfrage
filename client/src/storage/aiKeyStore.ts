const GEMINI_KEY_STORAGE = 'millionenfrage_gemini_key_v1';

export function loadLocalGeminiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(GEMINI_KEY_STORAGE) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveLocalGeminiKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = key.trim();
    if (!cleaned) {
      window.localStorage.removeItem(GEMINI_KEY_STORAGE);
    } else {
      window.localStorage.setItem(GEMINI_KEY_STORAGE, cleaned);
    }
  } catch {
    // Ignore storage issues
  }
}

export function clearLocalGeminiKey(): void {
  saveLocalGeminiKey('');
}
