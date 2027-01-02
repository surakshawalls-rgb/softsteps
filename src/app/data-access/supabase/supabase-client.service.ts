import { Injectable, inject } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseService } from '../../core/services/supabase.service';

/**
 * Reuses the single SupabaseClient instance owned by SupabaseService so the app
 * never spawns multiple GoTrueClient instances or drifts out of auth sync.
 */
@Injectable({
  providedIn: 'root',
})
export class SupabaseClientService {
  private readonly supabaseService = inject(SupabaseService);

  get client(): SupabaseClient {
    return this.supabaseService.client;
  }
}
