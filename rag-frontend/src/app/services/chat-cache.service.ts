import { Injectable } from '@angular/core';
import { AskResponse } from '../models/rag.models';

export interface CachedChat {
  question: string;
  response: AskResponse;
  timestamp: number;
}

@Injectable({ providedIn: 'root' })
export class ChatCacheService {
  private readonly STORAGE_KEY = 'rag-chat-history';
  private readonly PENDING_KEY = 'rag-pending-question';
  private readonly MAX_ITEMS = 50;

  constructor() {}

  saveChat(question: string, response: AskResponse): void {
    try {
      const history = this.getHistory();
      const newChat: CachedChat = {
        question,
        response,
        timestamp: Date.now()
      };

      // Aggiungi la nuova chat all'inizio
      history.unshift(newChat);

      // Mantieni solo gli ultimi MAX_ITEMS
      const trimmedHistory = history.slice(0, this.MAX_ITEMS);

      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(trimmedHistory));
    } catch (error) {
      console.warn('Errore nel salvataggio della cache chat:', error);
    }
  }

  getHistory(): CachedChat[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.warn('Errore nel caricamento della cache chat:', error);
      return [];
    }
  }

  getLatestChat(): CachedChat | null {
    const history = this.getHistory();
    return history.length > 0 ? history[0] : null;
  }

  clearHistory(): void {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
    } catch (error) {
      console.warn('Errore nella cancellazione della cache chat:', error);
    }
  }

  deleteChat(timestamp: number): void {
    try {
      const history = this.getHistory();
      const filtered = history.filter(chat => chat.timestamp !== timestamp);
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
    } catch (error) {
      console.warn('Errore nell\'eliminazione della chat:', error);
    }
  }

  savePendingQuestion(question: string): void {
    try {
      localStorage.setItem(this.PENDING_KEY, question);
    } catch (error) {
      console.warn('Errore nel salvataggio della domanda pendente:', error);
    }
  }

  getPendingQuestion(): string | null {
    try {
      return localStorage.getItem(this.PENDING_KEY);
    } catch (error) {
      console.warn('Errore nel caricamento della domanda pendente:', error);
      return null;
    }
  }

  clearPendingQuestion(): void {
    try {
      localStorage.removeItem(this.PENDING_KEY);
    } catch (error) {
      console.warn('Errore nella cancellazione della domanda pendente:', error);
    }
  }
}
