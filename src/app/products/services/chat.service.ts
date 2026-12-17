import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';
import { environment } from '@environments/environment';

/** El backend gratuito puede tardar ~1 min en despertar: el tope va por encima de eso. */
export const CHAT_TIMEOUT_MS = 90_000;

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
  /** El backend rechazó la consulta: el cliente muestra copy local, nunca `answer`. */
  blocked?: boolean;
  reason?: 'out_of_scope' | 'unsafe' | 'rate_limited';
  timestamp: string | Date;
}

@Injectable({
  providedIn: 'root',
})
export class ChatService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.baseUrl}/chat`;

  askQuestion(question: string, history: ChatHistoryTurn[] = []): Observable<ChatResponse> {
    return this.http
      .post<ChatResponse>(`${this.apiUrl}/ask`, { question, history })
      .pipe(timeout(CHAT_TIMEOUT_MS));
  }
}
