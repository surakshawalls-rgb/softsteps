import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { Subscription, filter } from 'rxjs';

import { LocalCacheService } from '../../../core/services/local-cache.service';

export interface MessageSegment {
  type: 'text' | 'bold' | 'link';
  value: string;
  href?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  segments: MessageSegment[];
  source?: 'gemini' | 'catalog' | 'cache';
  cached?: boolean;
  error?: boolean;
}

interface ChatApiResponse {
  reply?: string;
  source?: 'gemini' | 'catalog';
  interaction_id?: string | null;
  cached?: boolean;
  error?: string;
}

const SESSION_KEY = 'softsteps.chat.history.v1';
const INTERACTION_KEY = 'softsteps.chat.interaction.v1';
const FAQ_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes IndexedDB cache

const WELCOME_TEXT =
  'Hello! I am the Soft Steps AI Rug Concierge. Ask me about our handcrafted rugs (/shop), custom sizes (/custom-requirement), international shipping, Razorpay checkout, or order tracking (/orders/track).';

@Component({
  selector: 'app-ai-chatbot',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './ai-chatbot.html',
  styleUrl: './ai-chatbot.css',
})
export class AiChatbot implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly cache = inject(LocalCacheService);
  private routerSub?: Subscription;

  @ViewChild('messagesEnd') private messagesEnd?: ElementRef<HTMLElement>;

  readonly isOpen = signal(false);
  readonly isAdminRoute = signal(false);
  readonly sending = signal(false);
  readonly messages = signal<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: WELCOME_TEXT,
      segments: this.parseSegments(WELCOME_TEXT),
      source: 'catalog',
    },
  ]);

  draft = '';
  private lastInteractionId: string | null = null;

  readonly quickPrompts = [
    'Show popular rugs',
    'Do you ship internationally?',
    'Custom size & colours',
    'How do I track my order?',
    'Payment options',
  ];

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    this.checkRoute(this.router.url);
    this.routerSub = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => this.checkRoute(event.urlAfterRedirects || event.url));

    this.restoreSession();
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen()) {
      this.isOpen.set(false);
    }
  }

  toggleOpen(): void {
    this.isOpen.update(v => !v);
    if (this.isOpen()) {
      this.scrollToBottom();
    }
  }

  close(): void {
    this.isOpen.set(false);
  }

  sendQuickPrompt(prompt: string): void {
    if (this.sending()) return;
    this.draft = prompt;
    void this.send();
  }

  clearChat(): void {
    this.lastInteractionId = null;
    this.messages.set([
      {
        id: 'welcome',
        role: 'assistant',
        text: WELCOME_TEXT,
        segments: this.parseSegments(WELCOME_TEXT),
        source: 'catalog',
      },
    ]);
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(INTERACTION_KEY);
    } catch {
      // ignore storage errors
    }
  }

  async send(): Promise<void> {
    const text = this.draft.trim();
    if (!text || this.sending()) return;

    this.draft = '';
    this.appendMessage({
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      segments: [{ type: 'text', value: text }],
    });

    this.sending.set(true);
    this.scrollToBottom();

    const normalizedKey = `chat:faq:${text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()}`;

    try {
      // 1. Check client IndexedDB cache for repeat single-turn FAQs
      if (!this.lastInteractionId) {
        const cachedReply = await this.cache.get<{ reply: string; source: 'gemini' | 'catalog' }>(
          normalizedKey,
          false,
        );
        if (cachedReply?.reply) {
          this.appendMessage({
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: cachedReply.reply,
            segments: this.parseSegments(cachedReply.reply),
            source: 'cache',
            cached: true,
          });
          return;
        }
      }

      // 2. Call our cached backend endpoint (never exposes Gemini key)
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          previous_interaction_id: this.lastInteractionId ?? undefined,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as ChatApiResponse;
      if (!response.ok || !data.reply) {
        throw new Error(data.error || 'Assistant is temporarily unavailable. Please try again.');
      }

      if (data.interaction_id) {
        this.lastInteractionId = data.interaction_id;
        try {
          sessionStorage.setItem(INTERACTION_KEY, data.interaction_id);
        } catch {
          // ignore
        }
      }

      if (!this.lastInteractionId) {
        await this.cache.set(
          normalizedKey,
          { reply: data.reply, source: data.source ?? 'catalog' },
          FAQ_CACHE_TTL_MS,
        );
      }

      this.appendMessage({
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        segments: this.parseSegments(data.reply),
        source: data.source ?? 'catalog',
        cached: data.cached === true,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to reach our assistant right now. You can browse /shop or contact +91 70071 31072.';
      this.appendMessage({
        id: `e_${Date.now()}`,
        role: 'assistant',
        text: msg,
        segments: this.parseSegments(msg),
        error: true,
      });
    } finally {
      this.sending.set(false);
      this.scrollToBottom();
    }
  }

  /**
   * Safely parses markdown links ([label](/path)), raw internal paths (/products/...),
   * and **bold** spans without ever using innerHTML (100% XSS-safe).
   */
  parseSegments(text: string): MessageSegment[] {
    const internalPath =
      '\\/(?:products\\/[a-zA-Z0-9_-]+|shop|cart|checkout|orders(?:\\/track)?|custom-requirement|enquiries|categories|collections|about|contact)';
    const pattern = new RegExp(
      `\\[([^\\]]+)\\]\\((${internalPath})\\)|\\*\\*([^*]+)\\*\\*|(${internalPath})`,
      'g',
    );
    const segments: MessageSegment[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(text)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
      }
      if (match[1] && match[2]) {
        segments.push({ type: 'link', value: match[1], href: match[2] });
      } else if (match[3]) {
        segments.push({ type: 'bold', value: match[3] });
      } else if (match[4]) {
        segments.push({ type: 'link', value: match[4], href: match[4] });
      }
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      segments.push({ type: 'text', value: text.slice(lastIndex) });
    }

    return segments.length ? segments : [{ type: 'text', value: text }];
  }

  private appendMessage(msg: ChatMessage): void {
    this.messages.update(list => [...list.slice(-30), msg]);
    this.saveSession();
  }

  private scrollToBottom(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    setTimeout(() => {
      this.messagesEnd?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 40);
  }

  private checkRoute(url: string): void {
    const isAdmin = /^\/admin(?:\/|$)/i.test(url);
    this.isAdminRoute.set(isAdmin);
    if (isAdmin) {
      this.isOpen.set(false);
    }
  }

  private saveSession(): void {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.messages()));
    } catch {
      // ignore storage errors
    }
  }

  private restoreSession(): void {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Ensure restored segments stay valid with href
          this.messages.set(
            parsed.map(m => ({ ...m, segments: this.parseSegments(m.text) })),
          );
        }
      }
      this.lastInteractionId = sessionStorage.getItem(INTERACTION_KEY);
    } catch {
      // ignore
    }
  }
}
