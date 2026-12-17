import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';

import {
  ChatAssistantComponent,
  MAX_HISTORY_TURNS,
  MAX_MESSAGE_LENGTH,
  SLOW_RESPONSE_MS,
  mapChatError,
} from './chat-assistant.component';
import { ChatResponse, ChatService } from '@products/services/chat.service';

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
              urls: ['http://localhost:3000/api/files/product/a.jpg', 'https://x.test/b.jpg'],
            },
          ],
        }),
      );
      component.userMessage.set('muéstrame fotos');
      await component.sendMessage();
      fixture.detectChanges();

      const imgs: HTMLImageElement[] = Array.from(fixture.nativeElement.querySelectorAll('img'));
      expect(imgs.map((i) => i.getAttribute('src'))).toEqual([
        'http://localhost:3000/api/files/product/a.jpg',
        'https://x.test/b.jpg',
      ]);
      expect(imgs[0].alt).toContain("Men's Turbine Tee");
      expect(fixture.nativeElement.textContent).toContain("Men's Turbine Tee");
    });

    it('drops non-http(s) image URLs and products left without images', async () => {
      chatService.askQuestion.and.returnValue(
        of({
          ...reply('ok'),
          images: [
            { slug: 'a', title: 'A', urls: ['javascript:alert(1)', 'data:text/html,x'] },
            { slug: 'b', title: 'B', urls: ['https://x.test/ok.jpg'] },
          ],
        }),
      );
      component.userMessage.set('fotos');
      await component.sendMessage();
      fixture.detectChanges();

      const imgs: HTMLImageElement[] = Array.from(fixture.nativeElement.querySelectorAll('img'));
      expect(imgs.length).toBe(1);
      expect(imgs[0].getAttribute('src')).toBe('https://x.test/ok.jpg');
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
