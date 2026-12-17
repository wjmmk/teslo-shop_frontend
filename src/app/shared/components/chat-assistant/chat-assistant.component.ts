import { NgClass } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ChatHistoryTurn, ChatProductImages, ChatService } from '@products/services/chat.service';
import { ProductsCartService } from '@products/services/products-cart.service';
import { MarkdownBlock, parseMarkdown } from './chat-markdown';

export const MAX_MESSAGE_LENGTH = 500;
export const MAX_HISTORY_TURNS = 6;
export const SLOW_RESPONSE_MS = 8000;

const WELCOME_TEXT =
  '👋 ¡Hola! Soy el asistente de Teslo Shop. ¿En qué puedo ayudarte hoy?';

interface ChatMessage {
  from: 'user' | 'bot';
  text: string;
  blocks: MarkdownBlock[];
  images: ChatProductImages[];
  timestamp: Date;
  /** Solo los mensajes reales de la conversación viajan como historial. */
  inHistory: boolean;
}

/**
 * Defensa en profundidad: aunque Angular sanea [src], solo aceptamos http(s) y
 * descartamos productos que se queden sin ninguna imagen válida.
 */
export function sanitizeProductImages(images: ChatProductImages[] | undefined): ChatProductImages[] {
  return (images ?? [])
    .map((product) => ({ ...product, urls: product.urls.filter((url) => /^https?:\/\//i.test(url)) }))
    .filter((product) => product.urls.length > 0);
}

/** Traduce un error HTTP a un mensaje comprensible para el usuario. */
export function mapChatError(error: unknown): string {
  const status = error instanceof HttpErrorResponse ? error.status : -1;
  switch (status) {
    case 0:
      return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    case 400:
      return 'Tu pregunta no es válida o es demasiado larga. Intenta reformularla.';
    case 429:
      return 'Has hecho demasiadas consultas. Espera un momento antes de volver a intentarlo.';
    case 503:
      return 'El asistente no está disponible en este momento. Intenta más tarde.';
    default:
      return 'Lo siento, hubo un error al procesar tu solicitud. Por favor intenta de nuevo.';
  }
}

@Component({
  selector: 'chat-assistant',
  imports: [FormsModule, NgClass],
  templateUrl: './chat-assistant.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './chat-assistant.component.css',
})
export class ChatAssistantComponent {
  private readonly chatService = inject(ChatService);
  private readonly destroyRef = inject(DestroyRef);
  readonly productsCartService = inject(ProductsCartService);

  readonly maxLength = MAX_MESSAGE_LENGTH;
  readonly isOpen = signal(false);
  readonly userMessage = signal('');
  readonly isLoading = signal(false);
  readonly isSlow = signal(false);
  readonly error = signal<string | null>(null);
  readonly messages = signal<ChatMessage[]>([this.createMessage('bot', WELCOME_TEXT, false)]);

  /** Sugerencias que el catálogo sí puede responder. */
  readonly quickQuestions = [
    'Busco una chaqueta para hombre',
    '¿Qué hoodies tienen?',
    'Camisetas de mujer por menos de $40',
    '¿Qué tallas tienen las camisetas de hombre?',
  ];

  private slowTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      if (this.messages().length > 0) this.scrollToBottom();
    });
    this.destroyRef.onDestroy(() => this.clearSlowTimer());
  }

  toggleChat() {
    this.isOpen.update((v) => !v);
  }

  async sendMessage() {
    const message = this.userMessage().trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!message || this.isLoading()) return;

    // El historial se calcula ANTES de añadir la pregunta actual.
    const history = this.buildHistory();

    this.messages.update((msgs) => [...msgs, this.createMessage('user', message, true)]);
    this.userMessage.set('');
    this.isLoading.set(true);
    this.isSlow.set(false);
    this.error.set(null);
    this.slowTimer = setTimeout(() => this.isSlow.set(true), SLOW_RESPONSE_MS);

    try {
      const response = await firstValueFrom(this.chatService.askQuestion(message, history));
      this.messages.update((msgs) => [
        ...msgs,
        this.createMessage('bot', response.answer, true, sanitizeProductImages(response.images)),
      ]);
    } catch (error: unknown) {
      const text = mapChatError(error);
      this.error.set(text);
      this.messages.update((msgs) => [...msgs, this.createMessage('bot', `😕 ${text}`, false)]);
    } finally {
      this.clearSlowTimer();
      this.isSlow.set(false);
      this.isLoading.set(false);
    }
  }

  clearChat() {
    this.messages.set([this.createMessage('bot', WELCOME_TEXT, false)]);
    this.error.set(null);
  }

  sendQuickQuestion(question: string) {
    this.userMessage.set(question);
    void this.sendMessage();
  }

  /** Últimos turnos de la conversación mapeados al contrato del backend. */
  private buildHistory(): ChatHistoryTurn[] {
    return this.messages()
      .filter((m) => m.inHistory)
      .slice(-MAX_HISTORY_TURNS)
      .map((m) => ({ role: m.from === 'user' ? 'user' : 'model', text: m.text }));
  }

  private createMessage(
    from: 'user' | 'bot',
    text: string,
    inHistory: boolean,
    images: ChatProductImages[] = [],
  ): ChatMessage {
    return {
      from,
      text,
      blocks: from === 'bot' ? parseMarkdown(text) : [],
      images,
      timestamp: new Date(),
      inHistory,
    };
  }

  private clearSlowTimer() {
    if (this.slowTimer !== null) {
      clearTimeout(this.slowTimer);
      this.slowTimer = null;
    }
  }

  private scrollToBottom() {
    requestAnimationFrame(() => {
      const chatContainer = document.querySelector('.chat-messages');
      if (chatContainer) chatContainer.scrollTop = chatContainer.scrollHeight;
    });
  }
}
