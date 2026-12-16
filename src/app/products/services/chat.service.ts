import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@environments/environment';

export type ChatRole = 'user' | 'model';

/** Turno de conversación enviado al backend como contexto. */
export interface ChatHistoryTurn {
  role: ChatRole;
  text: string;
}

export interface ChatResponse {
  success: boolean;
  question: string;
  answer: string;
  timestamp: string | Date;
}

@Injectable({
  providedIn: 'root',
})
export class ChatService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.baseUrl}/chat`;

  askQuestion(question: string, history: ChatHistoryTurn[] = []): Observable<ChatResponse> {
    return this.http.post<ChatResponse>(`${this.apiUrl}/ask`, { question, history });
  }
}
