import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import {
  provideHttpClientTesting,
  HttpTestingController,
} from '@angular/common/http/testing';

import { ChatService, ChatResponse, ChatHistoryTurn, CHAT_TIMEOUT_MS } from './chat.service';
import { environment } from '@environments/environment';

const baseUrl = environment.baseUrl;

describe('ChatService', () => {
  let service: ChatService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(ChatService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should send a question and receive a response', () => {
    const mockResponse: ChatResponse = {
      success: true,
      question: 'What is this?',
      answer: 'This is a test answer.',
      timestamp: new Date().toISOString(),
    };

    service.askQuestion('What is this?', []).subscribe((response) => {
      expect(response.success).toBeTrue();
      expect(response.answer).toBe('This is a test answer.');
    });

    const req = httpMock.expectOne(`${baseUrl}/chat/ask`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ question: 'What is this?', history: [] });
    req.flush(mockResponse);
  });

  it('should send the history in the request body', () => {
    const history: ChatHistoryTurn[] = [
      { role: 'user', text: 'Busco una chaqueta' },
      { role: 'model', text: 'Tenemos la Jacket X' },
    ];

    service.askQuestion('¿Y de mujer?', history).subscribe();

    const req = httpMock.expectOne(`${baseUrl}/chat/ask`);
    expect(req.request.body).toEqual({ question: '¿Y de mujer?', history });
    req.flush({ success: true, question: '', answer: '', timestamp: new Date().toISOString() });
  });

  it('should default history to an empty array', () => {
    service.askQuestion('hola').subscribe();

    const req = httpMock.expectOne(`${baseUrl}/chat/ask`);
    expect(req.request.body.history).toEqual([]);
    req.flush({});
  });

  it('should fail with a TimeoutError when the backend never answers', fakeAsync(() => {
    let received: unknown;
    service.askQuestion('test').subscribe({ error: (err) => (received = err) });
    const req = httpMock.expectOne(`${baseUrl}/chat/ask`);

    tick(CHAT_TIMEOUT_MS - 1);
    expect(received).toBeUndefined();
    tick(1);
    expect(received instanceof TimeoutError).toBeTrue();
    expect(req.cancelled).toBeTrue();
  }));

  for (const status of [0, 400, 429, 503]) {
    it(`should propagate HTTP ${status} errors to the caller`, () => {
      let received: HttpErrorResponse | undefined;
      service.askQuestion('test').subscribe({ error: (err) => (received = err) });

      const req = httpMock.expectOne(`${baseUrl}/chat/ask`);
      if (status === 0) {
        req.error(new ProgressEvent('error'));
      } else {
        req.flush({ message: 'x' }, { status, statusText: 'err' });
      }
      expect(received?.status).toBe(status);
    });
  }
});
