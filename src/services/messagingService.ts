import { supabase } from '@/integrations/supabase/client';

// ============================================================================
// messagingService — client-side wrapper around the server-side messaging RPCs.
// Security lives on the DB: every RPC scopes data to auth.uid() and the
// messages INSERT goes through the existing RLS (sender_id = auth.uid()).
// No service_role, no hardcoded IDs, no demo data.
// ============================================================================

export interface ConversationSummary {
  conversation_id: string;
  other_user_id: string;
  other_name: string | null;
  other_nickname: string | null;
  other_avatar_url: string | null;
  last_message: string | null;
  last_message_at: string | null;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name: string | null;
  sender_nickname: string | null;
  sender_avatar_url: string | null;
  body: string;
  created_at: string;
  edited_at: string | null;
}

export const messagingService = {
  /**
   * Find an existing 1:1 conversation with another user, or create it
   * atomically server-side. Returns the conversation id.
   */
  async startConversation(otherUserId: string): Promise<string> {
    const { data, error } = await supabase
      .rpc('start_conversation', { p_other_user_id: otherUserId });

    if (error) throw error;
    if (!data) throw new Error('empty_conversation');
    return data as string;
  },

  /** List the current user's conversations (other participant + last msg). */
  async listConversations(): Promise<ConversationSummary[]> {
    const { data, error } = await supabase.rpc('list_my_conversations');
    if (error) throw error;
    return (data ?? []) as unknown as ConversationSummary[];
  },

  /** Get messages of a conversation the current user is a member of. */
  async getMessages(conversationId: string): Promise<MessageRow[]> {
    const { data, error } = await supabase.rpc('get_conversation_messages', {
      p_conversation_id: conversationId,
    });
    if (error) throw error;
    return (data ?? []) as unknown as MessageRow[];
  },

  /**
   * Insert a message. RLS (messages_insert_own) enforces sender_id =
   * auth.uid() server-side; we pass the client-derived id but never trust it.
   */
  async sendMessage(conversationId: string, body: string, senderId: string): Promise<void> {
    const { error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        body,
      });
    if (error) throw error;
  },
};
