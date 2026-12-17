import { NgClass } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, TimeoutError, firstValueFrom, takeUntil } from 'rxjs';
import { environment } from '@environments/environment';
import { ChatHistoryTurn, ChatProductImages, ChatService } from '@products/services/chat.service';
import { ProductsCartService } from '@products/services/products-cart.service';
import { MarkdownBlock, parseMarkdown } from './chat-markdown';
import {
  OUT_OF_SCOPE_MESSAGE,
  blockedMessage,
  evaluateAnswer,
  isLikelyOffTopic,
  normalizeUserInput,
} from './chat-output-policy';

export const MAX_MESSAGE_LENGTH = 500;
export const MAX_HISTORY_TURNS = 6;
export const MAX_SESSION_TURNS = 30;
export const SLOW_RESPONSE_MS = 8000;

const WELCOME_TEXT =
  '👋 ¡Hola! Soy el asistente de Teslo Shop. Te ayudo con productos, tallas, precios y envíos. ¿Qué estás buscando?';
const TURN_LIMIT_TEXT =
  'Alcanzaste el límite de preguntas de esta conversación. Pulsa "Nueva conversación" para empezar de nuevo.';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

interface ChatMessage {
  id: number;
  from: 'user' | 'bot';
  text: string;
  blocks: MarkdownBlock[];
  images: ChatProductImages[];
  timestamp: Date;
  /** Solo los mensajes reales de la conversación viajan como historial. */
  inHistory: boolean;
  isError?: boolean;
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** Las imágenes del catálogo solo se sirven desde nuestra propia API. */
const ALLOWED_IMAGE_ORIGINS = [originOf(environment.baseUrl)].filter((o): o is string => o !== null);

function isAllowedImageUrl(url: string): boolean {
  const origin = originOf(url);
  return origin !== null && ALLOWED_IMAGE_ORIGINS.includes(origin);
}

/**
 * Defensa en profundidad: aunque Angular sanea [src], solo aceptamos imágenes de nuestro
 * origen (una inyección de prompt podría emitir URLs de tracking) y descartamos productos
 * que se queden sin ninguna imagen válida.
 */
export function sanitizeProductImages(images: ChatProductImages[] | undefined): ChatProductImages[] {
  return (images ?? [])
    .map((product) => ({ ...product, urls: product.urls.filter(isAllowedImageUrl) }))
    .filter((product) => product.urls.length > 0);
}

/** Traduce un error HTTP a un mensaje comprensible para el usuario. */
export function mapChatError(error: unknown): string {
  if (error instanceof TimeoutError) {
    return 'La respuesta tardó demasiado. Inténtalo de nuevo en unos instantes.';
  }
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

  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly messagesRef = viewChild<ElementRef<HTMLElement>>('messagesEl');
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('chatInput');
  private readonly bubbleRef = viewChild<ElementRef<HTMLButtonElement>>('bubble');

  /** Debe declararse ANTES de `messages`: el mensaje de bienvenida ya consume un id. */
  private messageSeq = 0;

  readonly maxLength = MAX_MESSAGE_LENGTH;
  readonly isOpen = signal(false);
  readonly userMessage = signal('');
  readonly isLoading = signal(false);
  readonly isSlow = signal(false);
  readonly error = signal<string | null>(null);
  readonly messages = signal<ChatMessage[]>([this.createMessage('bot', WELCOME_TEXT, false)]);
  private readonly lastFailedQuestion = signal<string | null>(null);
  readonly canRetry = computed(() => this.lastFailedQuestion() !== null && !this.isLoading());

  /** Sugerencias que el catálogo sí puede responder. */
  readonly quickQuestions = [
    'Busco una chaqueta para hombre',
    '¿Qué hoodies tienen?',
    'Camisetas de mujer por menos de $40',
    '¿Qué tallas tienen las camisetas de hombre?',
  ];

  private slowTimer: ReturnType<typeof setTimeout> | null = null;
  /** Identifica la petición vigente: una respuesta de una petición anterior se descarta. */
  private requestSeq = 0;
  private readonly cancel$ = new Subject<void>();

  constructor() {
    effect(() => {
      if (this.isOpen() && this.messages().length > 0) this.scrollToBottom();
    });
    this.destroyRef.onDestroy(() => {
      this.cancel$.next();
      this.clearSlowTimer();
    });
  }

  toggleChat() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  open() {
    this.isOpen.set(true);
    requestAnimationFrame(() => this.inputRef()?.nativeElement.focus());
  }

  close() {
    this.isOpen.set(false);
    requestAnimationFrame(() => this.bubbleRef()?.nativeElement.focus());
  }

  onPanelKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.key !== 'Tab') return;

    const panel = this.panelRef()?.nativeElement;
    if (!panel) return;
    const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  onEnter(event: Event) {
    // Durante una composición IME, Enter confirma el texto: no debe enviar.
    if ((event as KeyboardEvent).isComposing) return;
    event.preventDefault();
    void this.sendMessage();
  }

  async sendMessage() {
    const message = normalizeUserInput(this.userMessage(), MAX_MESSAGE_LENGTH);
    if (!message || this.isLoading()) return;
    await this.submit(message);
  }

  async retry() {
    const question = this.lastFailedQuestion();
    if (!question || this.isLoading()) return;

    // Quita el turno fallido (pregunta + error) para no duplicarlo al reenviar.
    this.messages.update((msgs) => {
      const copy = [...msgs];
      if (copy.at(-1)?.isError) copy.pop();
      if (copy.at(-1)?.from === 'user') copy.pop();
      return copy;
    });
    await this.submit(question);
  }

  clearChat() {
    this.requestSeq++;
    this.cancel$.next();
    this.clearSlowTimer();
    this.isSlow.set(false);
    this.isLoading.set(false);
    this.messages.set([this.createMessage('bot', WELCOME_TEXT, false)]);
    this.error.set(null);
    this.lastFailedQuestion.set(null);
  }

  sendQuickQuestion(question: string) {
    this.userMessage.set(question);
    void this.sendMessage();
  }

  private async submit(message: string) {
    this.userMessage.set('');
    this.error.set(null);
    this.lastFailedQuestion.set(null);

    if (this.messages().filter((m) => m.from === 'user').length >= MAX_SESSION_TURNS) {
      this.appendMessages(this.createMessage('bot', TURN_LIMIT_TEXT, false));
      return;
    }

    // Heurística de UX (no de seguridad): evita gastar una petición en tareas obvias.
    if (isLikelyOffTopic(message)) {
      this.appendMessages(
        this.createMessage('user', message, false),
        this.createMessage('bot', OUT_OF_SCOPE_MESSAGE, false),
      );
      return;
    }

    // El historial se calcula ANTES de añadir la pregunta actual.
    const history = this.buildHistory();
    const userMessage = this.createMessage('user', message, true);
    this.appendMessages(userMessage);

    const requestId = ++this.requestSeq;
    this.isLoading.set(true);
    this.isSlow.set(false);
    this.clearSlowTimer();
    this.slowTimer = setTimeout(() => this.isSlow.set(true), SLOW_RESPONSE_MS);

    try {
      const response = await firstValueFrom(
        this.chatService.askQuestion(message, history).pipe(takeUntil(this.cancel$)),
        { defaultValue: null },
      );
      if (requestId !== this.requestSeq || response === null) return;

      const evaluation = response.blocked ? null : evaluateAnswer(response.answer ?? '');
      if (evaluation?.allowed) {
        this.appendMessages(
          this.createMessage('bot', evaluation.text, true, sanitizeProductImages(response.images)),
        );
      } else {
        // Bloqueada por el backend o fuera de política: copy local y el turno no entra al historial.
        const text = evaluation?.text ?? blockedMessage(response.reason);
        this.messages.update((msgs) => [
          ...msgs.map((m) => (m === userMessage ? { ...m, inHistory: false } : m)),
          this.createMessage('bot', text, false),
        ]);
      }
    } catch (error: unknown) {
      if (requestId !== this.requestSeq) return;
      const text = mapChatError(error);
      this.error.set(text);
      this.lastFailedQuestion.set(message);
      this.appendMessages({ ...this.createMessage('bot', `😕 ${text}`, false), isError: true });
    } finally {
      if (requestId === this.requestSeq) {
        this.clearSlowTimer();
        this.isSlow.set(false);
        this.isLoading.set(false);
      }
    }
  }

  private appendMessages(...added: ChatMessage[]) {
    this.messages.update((msgs) => [...msgs, ...added]);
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
      id: ++this.messageSeq,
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
      const chatContainer = this.messagesRef()?.nativeElement;
      if (chatContainer) chatContainer.scrollTop = chatContainer.scrollHeight;
    });
  }
}
