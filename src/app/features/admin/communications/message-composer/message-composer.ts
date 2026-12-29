import { DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  BUSINESS_DETAILS,
  MESSAGE_TEMPLATES,
  type CommunicationChannel,
} from '../../data/message-templates';
import { EmailCommunicationService } from '../../services/email-communication.service';
import { MessageTemplateService } from '../../services/message-template.service';
import { WhatsAppCommunicationService } from '../../services/whatsapp-communication.service';

interface EmailAttachment {
  filename: string;
  contentType: string;
  contentBase64: string;
  size: number;
}

interface SentHistoryItem {
  id: string;
  sentAt: string;
  channel: CommunicationChannel;
  recipient: string;
  recipientName: string;
  subject: string;
  body: string;
  attachmentCount: number;
}

const HISTORY_STORAGE_KEY = 'softsteps.admin.comm_history.v1';

@Component({
  selector: 'app-message-composer',
  standalone: true,
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './message-composer.html',
  styleUrl: './message-composer.css',
})
export class MessageComposer implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private querySub?: Subscription;

  readonly templates = MESSAGE_TEMPLATES;
  readonly businessDetails = BUSINESS_DETAILS;

  channel: CommunicationChannel = 'email';
  templateId = MESSAGE_TEMPLATES[0].id;
  recipientName = '';
  recipientCompany = '';
  recipientEmail = '';
  recipientPhone = '';
  productName = '';
  orderNumber = '';
  courierName = '';
  trackingNumber = '';
  messageContext = '';
  emailSubject = '';
  messageBody = '';
  bodyManuallyEdited = false;

  successMessage = '';
  errorMessage = '';
  copied = false;
  isSubmitting = false;

  attachments: EmailAttachment[] = [];
  readonly maxAttachmentBytes = 5 * 1024 * 1024;
  readonly maxAttachments = 5;
  readonly allowedAttachmentTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

  recentHistory: SentHistoryItem[] = [];

  constructor(
    private readonly messageTemplateService: MessageTemplateService,
    private readonly emailService: EmailCommunicationService,
    private readonly whatsappService: WhatsAppCommunicationService,
  ) {}

  ngOnInit(): void {
    this.recentHistory = this.loadHistory();
    this.querySub = this.route.queryParamMap.subscribe(params => {
      const channel = params.get('channel');
      if (channel === 'email' || channel === 'whatsapp') {
        this.channel = channel;
      }

      const template = params.get('template');
      if (template && this.templates.some(t => t.id === template)) {
        this.templateId = template;
      }

      if (params.get('name')) this.recipientName = params.get('name')!.trim();
      if (params.get('to')) this.recipientEmail = params.get('to')!.trim();
      if (params.get('phone')) this.recipientPhone = params.get('phone')!.trim();
      if (params.get('company')) this.recipientCompany = params.get('company')!.trim();
      if (params.get('product')) this.productName = params.get('product')!.trim();
      if (params.get('order')) this.orderNumber = params.get('order')!.trim();
      if (params.get('courier')) this.courierName = params.get('courier')!.trim();
      if (params.get('tracking')) this.trackingNumber = params.get('tracking')!.trim();

      this.bodyManuallyEdited = false;
      this.syncTemplate(true);
    });
  }

  ngOnDestroy(): void {
    this.querySub?.unsubscribe();
  }

  get selectedTemplate() {
    return this.templates.find(template => template.id === this.templateId) ?? this.templates[0];
  }

  get totalAttachmentBytes(): number {
    return this.attachments.reduce((sum, item) => sum + item.size, 0);
  }

  get attachmentPercent(): number {
    return Math.min(100, Math.round((this.totalAttachmentBytes / this.maxAttachmentBytes) * 100));
  }

  get unresolvedPlaceholders(): string[] {
    const text = `${this.emailSubject} ${this.messageBody}`;
    const matches = text.match(/\{\{[A-Za-z0-9_]+\}\}/g) ?? [];
    return Array.from(new Set(matches));
  }

  get isOrderTemplate(): boolean {
    return this.templateId === 'order-status-update' || this.templateId === 'shipping-dispatch-update';
  }

  onChannelChange(): void {
    this.clearMessages();
    this.bodyManuallyEdited = false;
    this.syncTemplate(true);
  }

  onTemplateChange(): void {
    this.clearMessages();
    this.bodyManuallyEdited = false;
    this.syncTemplate(true);
  }

  onFieldChange(): void {
    if (!this.bodyManuallyEdited) {
      this.syncTemplate(false);
    }
  }

  onBodyInput(): void {
    this.bodyManuallyEdited = true;
  }

  resetToTemplate(): void {
    this.bodyManuallyEdited = false;
    this.syncTemplate(true);
  }

  async onAttachmentSelection(event: Event): Promise<void> {
    this.clearMessages();
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';

    for (const file of files) {
      if (this.attachments.length >= this.maxAttachments) {
        this.errorMessage = `You can attach up to ${this.maxAttachments} files per email.`;
        break;
      }
      if (!this.allowedAttachmentTypes.includes(file.type)) {
        this.errorMessage = `${file.name}: only JPG, PNG, WebP, and PDF files are allowed.`;
        continue;
      }
      if (file.size <= 0 || file.size > this.maxAttachmentBytes) {
        this.errorMessage = `${file.name}: file must be between 1 byte and 5 MB.`;
        continue;
      }
      if (this.attachments.some(item => item.filename === file.name && item.size === file.size)) {
        continue;
      }
      if (this.totalAttachmentBytes + file.size > this.maxAttachmentBytes) {
        this.errorMessage = 'The total attachment size cannot exceed 5 MB.';
        break;
      }

      const contentBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
        reader.onload = () => {
          const result = String(reader.result ?? '');
          const comma = result.indexOf(',');
          if (comma < 0) reject(new Error(`Could not encode ${file.name}.`));
          else resolve(result.slice(comma + 1));
        };
        reader.readAsDataURL(file);
      }).catch(error => {
        this.errorMessage = error instanceof Error ? error.message : 'Could not read attachment.';
        return '';
      });

      if (contentBase64) {
        this.attachments.push({
          filename: file.name.replace(/[\\/\r\n"]/g, '_').slice(0, 120),
          contentType: file.type,
          contentBase64,
          size: file.size,
        });
      }
    }
  }

  removeAttachment(index: number): void {
    this.attachments.splice(index, 1);
  }

  async sendEmail(): Promise<void> {
    this.clearMessages();

    const trimmedEmail = this.recipientEmail.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      this.errorMessage = 'Please enter a valid recipient email address before sending.';
      return;
    }

    const subject = this.emailSubject.trim();
    const body = this.messageBody.trim();

    if (!subject) {
      this.errorMessage = 'Please enter an email subject before sending.';
      return;
    }
    if (!body) {
      this.errorMessage = 'Message body cannot be empty.';
      return;
    }

    const unresolved = this.unresolvedPlaceholders;
    if (unresolved.length > 0) {
      this.errorMessage = `Replace unresolved placeholder(s) before sending: ${unresolved.join(', ')}`;
      return;
    }

    this.isSubmitting = true;
    const sentAttachmentCount = this.attachments.length;

    try {
      // Send the EXACT edited subject, body, and attachments!
      const result = await this.emailService.sendEmail({
        to: trimmedEmail,
        subject,
        body,
        senderName: this.businessDetails.businessName,
        senderEmail: this.businessDetails.businessEmail,
        attachments: this.attachments.map(file => ({
          filename: file.filename,
          contentType: file.contentType,
          contentBase64: file.contentBase64,
        })),
      });

      if (result.ok) {
        this.successMessage =
          sentAttachmentCount > 0
            ? `${result.message} (${sentAttachmentCount} attachment${sentAttachmentCount === 1 ? '' : 's'} included.)`
            : result.message;

        this.pushHistory({
          id: `${Date.now()}`,
          sentAt: new Date().toISOString(),
          channel: 'email',
          recipient: trimmedEmail,
          recipientName: this.recipientName.trim() || trimmedEmail,
          subject,
          body,
          attachmentCount: sentAttachmentCount,
        });
        this.attachments = [];
      } else {
        this.errorMessage = result.message;
      }
    } finally {
      this.isSubmitting = false;
    }
  }

  openWhatsApp(): void {
    this.clearMessages();

    const phone = this.recipientPhone.trim();
    if (!phone) {
      this.errorMessage = 'Please enter the recipient WhatsApp number before opening WhatsApp.';
      return;
    }

    const body = this.messageBody.trim() || this.getCurrentMessageBody();
    const unresolved = this.unresolvedPlaceholders;
    if (unresolved.length > 0) {
      this.errorMessage = `Replace unresolved placeholder(s) before sending: ${unresolved.join(', ')}`;
      return;
    }

    try {
      const url = this.whatsappService.buildWhatsAppUrl(phone, body);
      window.open(url, '_blank', 'noopener,noreferrer');
      this.successMessage =
        'WhatsApp opened successfully. Please confirm and send the prefilled message from the app.';

      this.pushHistory({
        id: `${Date.now()}`,
        sentAt: new Date().toISOString(),
        channel: 'whatsapp',
        recipient: phone,
        recipientName: this.recipientName.trim() || phone,
        subject: this.selectedTemplate.name,
        body,
        attachmentCount: 0,
      });
    } catch (error) {
      this.errorMessage =
        error instanceof Error ? error.message : 'Unable to open WhatsApp with the provided number.';
    }
  }

  async copyBody(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.messageBody);
      this.copied = true;
      setTimeout(() => (this.copied = false), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  restoreFromHistory(entry: SentHistoryItem): void {
    this.clearMessages();
    this.channel = entry.channel;
    this.recipientName = entry.recipientName === entry.recipient ? '' : entry.recipientName;
    if (entry.channel === 'email') {
      this.recipientEmail = entry.recipient;
      this.emailSubject = entry.subject;
    } else {
      this.recipientPhone = entry.recipient;
    }
    this.messageBody = entry.body;
    this.bodyManuallyEdited = true;
  }

  clearHistory(): void {
    this.recentHistory = [];
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  syncTemplate(force = false): void {
    if (this.bodyManuallyEdited && !force) {
      return;
    }

    const template = this.selectedTemplate;
    const rendered = this.messageTemplateService.renderTemplate(template, this.channel, {
      buyerName: this.recipientName,
      companyName: this.recipientCompany,
      productName: this.productName,
      orderNumber: this.orderNumber,
      courierName: this.courierName,
      trackingNumber: this.trackingNumber,
      senderName: this.businessDetails.businessName,
      senderEmail: this.businessDetails.businessEmail,
      website: this.businessDetails.website,
    });

    if (this.channel === 'email') {
      this.emailSubject = rendered.subject;
    }

    this.messageBody = this.appendContextToBody(rendered.body, this.messageContext);
  }

  private appendContextToBody(body: string, extraContext: string): string {
    const trimmed = extraContext.trim();
    if (!trimmed) return body;
    return `${body}\n\nAdditional context:\n${trimmed}`;
  }

  private getCurrentMessageBody(): string {
    return (
      this.messageBody ||
      this.appendContextToBody(this.selectedTemplate.whatsappBody, this.messageContext)
    );
  }

  private clearMessages(): void {
    this.successMessage = '';
    this.errorMessage = '';
  }

  private pushHistory(item: SentHistoryItem): void {
    this.recentHistory = [item, ...this.recentHistory].slice(0, 10);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(this.recentHistory));
    } catch {
      // ignore quota errors
    }
  }

  private loadHistory(): SentHistoryItem[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) ?? '[]');
      return Array.isArray(parsed) ? (parsed as SentHistoryItem[]).slice(0, 10) : [];
    } catch {
      return [];
    }
  }
}
