import axiosInstance from './axiosInstance';
import type { DocumentItem } from '../types';

export const documentApi = {
  async list(): Promise<DocumentItem[]> {
    const res = await axiosInstance.get('/documents/');
    return res.data;
  },

  async get(id: number): Promise<DocumentItem> {
    const res = await axiosInstance.get(`/documents/${id}/`);
    return res.data;
  },

  fileUrl(id: number): string {
    const baseURL = (axiosInstance.defaults.baseURL || '/api').replace(/\/$/, '');
    return `${baseURL}/documents/${id}/file/`;
  },

  async upload(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<{ success: boolean; document_id: number; error?: string }> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await axiosInstance.post('/documents/upload/', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 10 * 60 * 1000,
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress?.(percent);
        }
      },
    });
    return res.data;
  },

  async delete(id: number): Promise<{ success: boolean }> {
    const res = await axiosInstance.delete(`/documents/${id}/delete/`);
    return res.data;
  },
};
