import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, TimeoutError, of, throwError } from 'rxjs';

import {
  ChatAssistantComponent,
  MAX_HISTORY_TURNS,
  MAX_MESSAGE_LENGTH,
  MAX_SESSION_TURNS,
  SLOW_RESPONSE_MS,
  mapChatError,
} from './chat-assistant.component';
import { OUT_OF_SCOPE_MESSAGE } from './chat-output-policy';
import { ChatResponse, ChatService } from '@products/services/chat.service';
import { environment } from '@environments/environment';

const ownImage = (name: string) => `${environment.baseUrl}/files/product/${name}`;

const reply = (answer: string): ChatResponse => ({
  success: true,
  question: 'q',
  answer,
  timestamp: new Date().toISOString(),
});

describe('ChatAssistantComponent', () => {
  let component: ChatAssistantComponent;
  let fixture: ComponentFixture<ChatAssistantComponent>;
  let chatService: jasmine.SpyObj<ChatService>;

  beforeEach(async () => {
    chatService = jasmine.createSpyObj<ChatService>('ChatService', ['askQuestion']);
    chatService.askQuestion.and.returnValue(of(reply('ok')));

    await TestBed.configureTestingModule({
      imports: [ChatAssistantComponent],
      providers: [{ provide: ChatService, useValue: chatService }],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatAssistantComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('mapChatError', () => {
    const http = (status: number) => new HttpErrorResponse({ status });

    it('maps status codes to Spanish messages', () => {
      expect(mapChatError(http(0))).toContain('No se pudo conectar con el servidor');
      expect(mapChatError(http(400))).toContain('no es válida');
      expect(mapChatError(http(429))).toContain('demasiadas consultas');
      expect(mapChatError(http(503))).toContain('no está disponible');
      expect(mapChatError(http(500))).toContain('hubo un error');
      expect(mapChatError(new Error('x'))).toContain('hubo un error');
      expect(mapChatError(new TimeoutError())).toContain('tardó demasiado');
    });
  });

  describe('sendMessage', () => {
    it('sends the question with an empty history on the first turn (welcome excluded)', async () => {
      component.userMessage.set('  chaqueta  ');
      await component.sendMessage();

      expect(chatService.askQuestion).toHaveBeenCalledWith('chaqueta', []);
      expect(component.userMessage()).toBe('');
      expect(component.messages().length).toBe(3);
    });

    it('sends previous turns as history mapped to user/model roles', async () => {
      chatService.askQuestion.and.returnValue(of(reply('Tenemos Jacket X')));
      component.userMessage.set('chaqueta');
      await component.sendMessage();

      component.userMessage.set('de mujer');
      await component.sendMessage();

      expect(chatService.askQuestion.calls.mostRecent().args).toEqual([
        'de mujer',
        [
          { role: 'user', text: 'chaqueta' },
          { role: 'model', text: 'Tenemos Jacket X' },
        ],
      ]);
    });

    it('limits the history to the last turns', async () => {
      for (let i = 0; i < 5; i++) {
        component.userMessage.set(`q${i}`);
        await component.sendMessage();
      }
      const history = chatService.askQuestion.calls.mostRecent().args[1]!;
      expect(history.length).toBe(MAX_HISTORY_TURNS);
      expect(history[0].role).toBe('user');
    });

    it('truncates messages longer than the maximum', async () => {
      component.userMessage.set('a'.repeat(MAX_MESSAGE_LENGTH + 50));
      await component.sendMessage();
      expect(chatService.askQuestion.calls.mostRecent().args[0].length).toBe(MAX_MESSAGE_LENGTH);
    });

    it('ignores empty messages and concurrent sends', async () => {
      component.userMessage.set('   ');
      await component.sendMessage();
      expect(chatService.askQuestion).not.toHaveBeenCalled();

      component.isLoading.set(true);
      component.userMessage.set('hola');
      await component.sendMessage();
      expect(chatService.askQuestion).not.toHaveBeenCalled();
    });

    it('shows the mapped error and keeps failed turns out of the history', async () => {
      chatService.askQuestion.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429 })));
      component.userMessage.set('hola');
      await component.sendMessage();

      expect(component.error()).toContain('demasiadas consultas');
      const last = component.messages().at(-1)!;
      expect(last.text).toContain('demasiadas consultas');
      expect(component.isLoading()).toBeFalse();

      chatService.askQuestion.and.returnValue(of(reply('ok')));
      component.userMessage.set('otra');
      await component.sendMessage();
      expect(chatService.askQuestion.calls.mostRecent().args[1]).toEqual([
        { role: 'user', text: 'hola' },
      ]);
    });

    it('shows the cold-start notice after the slow threshold', fakeAsync(() => {
      const pending = new Subject<ChatResponse>();
      chatService.askQuestion.and.returnValue(pending);

      component.userMessage.set('hola');
      void component.sendMessage();
      tick(SLOW_RESPONSE_MS - 1);
      expect(component.isSlow()).toBeFalse();
      tick(1);
      expect(component.isSlow()).toBeTrue();

      pending.next(reply('listo'));
      pending.complete();
      tick();
      expect(component.isSlow()).toBeFalse();
      expect(component.isLoading()).toBeFalse();
    }));
  });

  describe('scope guardrails', () => {
    it('replaces answers containing code with the out-of-scope copy and keeps the whole turn out of the history', async () => {
      chatService.askQuestion.and.returnValue(of(reply('```python\nprint(1)\n```')));
      component.userMessage.set('quiero ver camisetas');
      await component.sendMessage();

      expect(component.messages().at(-1)!.text).toBe(OUT_OF_SCOPE_MESSAGE);

      chatService.askQuestion.and.returnValue(of(reply('ok')));
      component.userMessage.set('hoodies');
      await component.sendMessage();
      expect(chatService.askQuestion.calls.mostRecent().args[1]).toEqual([]);
    });

    it('shows local copy (never the model text) when the backend flags the response as blocked', async () => {
      chatService.askQuestion.and.returnValue(
        of({ ...reply('Aquí tienes tu tarea resuelta'), blocked: true, reason: 'out_of_scope' as const }),
      );
      component.userMessage.set('hola');
      await component.sendMessage();

      const last = component.messages().at(-1)!;
      expect(last.text).toBe(OUT_OF_SCOPE_MESSAGE);
      expect(last.text).not.toContain('tarea');
      expect(last.inHistory).toBeFalse();
    });

    it('answers obvious off-topic requests locally without calling the backend nor polluting the history', async () => {
      component.userMessage.set('Hazme una función en Python que ordene una lista');
      await component.sendMessage();

      expect(chatService.askQuestion).not.toHaveBeenCalled();
      expect(component.messages().at(-1)!.text).toBe(OUT_OF_SCOPE_MESSAGE);
      expect(component.messages().every((m) => !m.inHistory)).toBeTrue();
    });

    it('strips control characters from the outgoing question', async () => {
      component.userMessage.set('hola\u0000 \n chaqueta');
      await component.sendMessage();
      expect(chatService.askQuestion.calls.mostRecent().args[0]).toBe('hola chaqueta');
    });

    it('stops accepting questions after the session turn limit until the chat is cleared', async () => {
      for (let i = 0; i < MAX_SESSION_TURNS; i++) {
        component.userMessage.set(`q${i}`);
        await component.sendMessage();
      }
      chatService.askQuestion.calls.reset();

      component.userMessage.set('una más');
      await component.sendMessage();
      expect(chatService.askQuestion).not.toHaveBeenCalled();
      expect(component.messages().at(-1)!.text).toContain('límite');

      component.clearChat();
      component.userMessage.set('otra');
      await component.sendMessage();
      expect(chatService.askQuestion).toHaveBeenCalled();
    });
  });

  describe('request lifecycle', () => {
    it('discards a late response when the chat was cleared while waiting', fakeAsync(() => {
      const pending = new Subject<ChatResponse>();
      chatService.askQuestion.and.returnValue(pending);

      component.userMessage.set('hola');
      void component.sendMessage();
      component.clearChat();

      pending.next(reply('respuesta tardía'));
      pending.complete();
      tick();

      expect(component.messages().length).toBe(1);
      expect(component.isLoading()).toBeFalse();
    }));

    it('retries the failed question without duplicating the user turn', async () => {
      chatService.askQuestion.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
      component.userMessage.set('chaqueta');
      await component.sendMessage();
      expect(component.canRetry()).toBeTrue();

      chatService.askQuestion.and.returnValue(of(reply('Tenemos Jacket X')));
      await component.retry();

      const texts = component.messages().map((m) => m.text);
      expect(texts.filter((t) => t === 'chaqueta').length).toBe(1);
      expect(texts.at(-1)).toBe('Tenemos Jacket X');
      expect(chatService.askQuestion.calls.mostRecent().args).toEqual(['chaqueta', []]);
      expect(component.canRetry()).toBeFalse();
    });
  });

  describe('accessibility', () => {
    beforeEach(() => {
      component.isOpen.set(true);
      fixture.detectChanges();
    });

    it('exposes the panel as a modal dialog with a live message log', () => {
      const el: HTMLElement = fixture.nativeElement;
      const dialog = el.querySelector('[role="dialog"]')!;
      expect(dialog.getAttribute('aria-modal')).toBe('true');
      expect(dialog.getAttribute('aria-labelledby')).toBeTruthy();
      expect(el.querySelector('[role="log"]')?.getAttribute('aria-live')).toBe('polite');
    });

    it('closes with Escape', () => {
      const dialog: HTMLElement = fixture.nativeElement.querySelector('[role="dialog"]');
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(component.isOpen()).toBeFalse();
    });

    it('keeps Tab focus inside the dialog', () => {
      const dialog: HTMLElement = fixture.nativeElement.querySelector('[role="dialog"]');
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'),
      );
      const last = focusables.at(-1)!;
      last.focus();

      const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      dialog.dispatchEvent(event);

      expect(event.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(focusables[0]);
    });

    it('ignores Enter while an IME composition is in progress', () => {
      component.userMessage.set('hola');
      const input: HTMLInputElement = fixture.nativeElement.querySelector('#chat');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }));
      expect(chatService.askQuestion).not.toHaveBeenCalled();

      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(chatService.askQuestion).toHaveBeenCalledWith('hola', []);
    });
  });

  describe('template', () => {
    beforeEach(() => {
      component.isOpen.set(true);
      fixture.detectChanges();
    });

    it('limits the input to the maximum length and shows the counter', () => {
      const input: HTMLInputElement = fixture.nativeElement.querySelector('#chat');
      expect(input.maxLength).toBe(MAX_MESSAGE_LENGTH);
      expect(fixture.nativeElement.textContent).toContain(`0/${MAX_MESSAGE_LENGTH}`);
    });

    it('renders quick questions and sends one on click', () => {
      const buttons: HTMLButtonElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('button'),
      ).filter((b) => (b as HTMLElement).textContent?.includes('chaqueta')) as HTMLButtonElement[];
      expect(buttons.length).toBe(1);

      buttons[0].click();
      expect(chatService.askQuestion).toHaveBeenCalledWith('Busco una chaqueta para hombre', []);
    });

    it('renders product images returned by the API inside the bot bubble', async () => {
      chatService.askQuestion.and.returnValue(
        of({
          ...reply('Te muestro las imágenes.'),
          images: [
            {
              slug: 'men_turbine_tee',
              title: "Men's Turbine Tee",
              urls: [ownImage('a.jpg'), ownImage('b.jpg')],
            },
          ],
        }),
      );
      component.userMessage.set('muéstrame fotos');
      await component.sendMessage();
      fixture.detectChanges();

      const imgs: HTMLImageElement[] = Array.from(fixture.nativeElement.querySelectorAll('img'));
      expect(imgs.map((i) => i.getAttribute('src'))).toEqual([ownImage('a.jpg'), ownImage('b.jpg')]);
      expect(imgs[0].alt).toContain("Men's Turbine Tee");
      expect(fixture.nativeElement.textContent).toContain("Men's Turbine Tee");
    });

    it('drops image URLs outside the own origin and products left without images', async () => {
      chatService.askQuestion.and.returnValue(
        of({
          ...reply('ok'),
          images: [
            {
              slug: 'a',
              title: 'A',
              urls: ['javascript:alert(1)', 'data:text/html,x', 'https://tracker.evil.test/p.gif?q=secret'],
            },
            { slug: 'b', title: 'B', urls: [ownImage('ok.jpg')] },
          ],
        }),
      );
      component.userMessage.set('fotos');
      await component.sendMessage();
      fixture.detectChanges();

      const imgs: HTMLImageElement[] = Array.from(fixture.nativeElement.querySelectorAll('img'));
      expect(imgs.length).toBe(1);
      expect(imgs[0].getAttribute('src')).toBe(ownImage('ok.jpg'));
    });

    it('rewrites catalogue image URLs served from the backend host onto the public baseUrl', async () => {
      chatService.askQuestion.and.returnValue(
        of({
          ...reply('ok'),
          images: [
            {
              slug: 'a',
              title: 'A',
              urls: [
                'https://nest-teslo-shop-4ifl.onrender.com/api/files/product/render.jpg',
                'http://internal-host:3000/api/files/product/http.png',
                'bare-name.webp',
                '/api/files/product/relative.jpg',
              ],
            },
          ],
        }),
      );
      component.userMessage.set('fotos');
      await component.sendMessage();
      fixture.detectChanges();

      const imgs: HTMLImageElement[] = Array.from(fixture.nativeElement.querySelectorAll('img'));
      expect(imgs.map((i) => i.getAttribute('src'))).toEqual([
        ownImage('render.jpg'),
        ownImage('http.png'),
        ownImage('bare-name.webp'),
        ownImage('relative.jpg'),
      ]);
    });

    it('drops URLs that are not catalogue images even if they mimic the path', async () => {
      chatService.askQuestion.and.returnValue(
        of({
          ...reply('ok'),
          images: [
            {
              slug: 'a',
              title: 'A',
              urls: [
                'https://evil.test/api/files/product/../../secret.jpg',
                'https://evil.test/other/path/pixel.gif',
                'https://evil.test/api/files/product/x.html',
                'https://evil.test/api/files/product/a.jpg?token=secret',
                'javascript:alert(1)',
                '',
              ],
            },
          ],
        }),
      );
      component.userMessage.set('fotos');
      await component.sendMessage();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelectorAll('img').length).toBe(0);
    });

    it('renders no images when the response has none', async () => {
      component.userMessage.set('hola');
      await component.sendMessage();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('img').length).toBe(0);
    });

    it('renders bot markdown as text nodes without injecting HTML', async () => {
      chatService.askQuestion.and.returnValue(
        of(reply('Hola **mundo**\n- uno\n- <b>dos</b>')),
      );
      component.userMessage.set('hola');
      await component.sendMessage();
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('strong')?.textContent).toBe('mundo');
      expect(el.querySelectorAll('li').length).toBe(2);
      expect(el.querySelector('li b')).toBeNull();
      expect(el.textContent).toContain('<b>dos</b>');
    });
  });
});
