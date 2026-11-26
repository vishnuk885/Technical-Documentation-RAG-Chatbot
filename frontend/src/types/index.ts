export interface User {
  id: number;
  username: string;
  email?: string;
  is_staff?: boolean;
  date_joined?: string;
}

export interface DocumentItem {
  id: number;
  title: string;
  original_filename: string;
  file_size?: number;
  status: 'pending' | 'processing' | 'ready' | 'error';
  total_pages?: number;
  total_chunks?: number;
  uploaded_at: string;
  indexed_at?: string;
  error_message?: string;
}

export interface Citation {
  document: string;
  page?: number;
  snippet: string;
}

export interface ChatResponse {
  success: boolean;
  answer?: string;
  provider?: string;
  model?: string;
  citations?: Citation[];
  conversation_id?: number;
  error?: string;
}

export interface ConversationItem {
  id: number;
  title: string;
  created_at: string;
  message_count?: number;
}

export interface ChatMessage {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
  created_at?: string;
  citations?: Citation[];
  provider?: string;
  model?: string;
}
