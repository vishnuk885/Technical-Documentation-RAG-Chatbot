import axiosInstance from './axiosInstance';
import type { ChatResponse, ConversationItem, ChatMessage } from '../types';

export const chatApi = {
  async providerStatus(): Promise<any> {
    const res = await axiosInstance.get('/providers/');
    return res.data;
  },
  async ask(
    question: string,
    conversationId?: number,
    options?: {
      context_mode?: 'none' | 'single' | 'multiple' | 'all';
      document_ids?: number[];
      provider_mode?: 'automatic' | 'manual';
      provider?: 'groq' | 'ollama';
      model?: string;
      fallback?: boolean;
    },
  ): Promise<ChatResponse> {
    const res = await axiosInstance.post('/chat/', {
      question,
      conversation_id: conversationId,
      ...options,
    }, { timeout: 180000 });
    return res.data;
  },

  async listConversations(): Promise<ConversationItem[]> {
    const res = await axiosInstance.get('/conversations/');
    return res.data;
  },

  async getConversation(
    id: number
  ): Promise<{
    id: number;
    created_at: string;
    document_context_mode?: 'none' | 'single' | 'multiple' | 'all';
    document_ids?: number[];
    messages: ChatMessage[];
  }> {
    const res = await axiosInstance.get(`/conversations/${id}/`);
    return res.data;
  },

  async deleteConversation(id: number): Promise<{ success: boolean }> {
    const res = await axiosInstance.delete(`/conversations/${id}/`);
    return res.data;
  },
};
