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

/** Imágenes de un producto devueltas por la herramienta get_product_images del backend. */
export interface ChatProductImages {
  slug: string;
  title: string;
  urls: string[];
}

export interface ChatResponse {
  success: boolean;
  question: string;
  answer: string;
  /** Solo presente cuando el asistente consultó imágenes de producto. */
  images?: ChatProductImages[];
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
