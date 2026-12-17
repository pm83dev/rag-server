import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AskResponse } from '../../models/rag.models';
import { ChatCacheService } from '../../services/chat-cache.service';
import { RagApiService } from '../../services/rag-api.service';

@Component({
  selector: 'app-ask',
  imports: [FormsModule],
  templateUrl: './ask.html',
  styleUrl: './ask.scss'
})
export class Ask implements OnInit, OnDestroy {
  question = signal('');
  isLoading = signal(false);
  response = signal<AskResponse | null>(null);
  errorMessage = signal<string | null>(null);
  private currentSubscription: Subscription | null = null;

  constructor(private api: RagApiService, private chatCache: ChatCacheService) {}

  ngOnInit(): void {
    // Prima controlla se c'è una domanda pendente
    const pendingQuestion = this.chatCache.getPendingQuestion();
    if (pendingQuestion) {
      this.question.set(pendingQuestion);
      // Riprova automaticamente la domanda pendente
      setTimeout(() => this.ask(), 100);
      return;
    }

    // Altrimenti carica l'ultima chat salvata
    const latestChat = this.chatCache.getLatestChat();
    if (latestChat) {
      this.question.set(latestChat.question);
      this.response.set(latestChat.response);
    }
  }

  ngOnDestroy(): void {
    // Non annulliamo la subscription qui, la lasciamo completare
    // La risposta verrà salvata nella cache anche se l'utente cambia tab
  }

  displayId(id: string): string {
    const match = id.match(/[0-9a-f-]{36}/i);
    return match ? match[0] : id;
  }

  reset(): void {
    this.question.set('');
    this.response.set(null);
    this.errorMessage.set(null);
    // Non cancelliamo la cache qui, potrebbe essere utile per lo storico
  }

  ask(): void {
    const q = this.question().trim();
    if (!q) {
      return;
    }

    // Annulla la subscription precedente se esiste
    if (this.currentSubscription) {
      this.currentSubscription.unsubscribe();
    }

    this.isLoading.set(true);
    this.response.set(null);
    this.errorMessage.set(null);

    // Salviamo la domanda in corso nella cache prima di iniziare
    this.chatCache.savePendingQuestion(q);

    this.currentSubscription = this.api.ask(q).subscribe({
      next: (res) => {
        this.response.set(res);
        this.isLoading.set(false);
        // Salva la chat completa nella cache
        this.chatCache.saveChat(q, res);
        // Rimuovi la domanda pendente
        this.chatCache.clearPendingQuestion();
      },
      error: (err) => {
        this.errorMessage.set(err?.error ?? 'Errore durante la richiesta.');
        this.isLoading.set(false);
        // Rimuovi la domanda pendente in caso di errore
        this.chatCache.clearPendingQuestion();
      }
    });
  }
}
