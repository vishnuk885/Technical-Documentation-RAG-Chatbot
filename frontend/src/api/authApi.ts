import axiosInstance from './axiosInstance';
import type { User } from '../types';

export const authApi = {
  async register(username: string, password: string):Promise<{ success: boolean; user_id: number; username: string }> {
    const res = await axiosInstance.post('/auth/register/', { username, password });
    return res.data;
  },

  async login(username: string, password: string): Promise<{ success: boolean; user_id: number; username: string }> {
    const res = await axiosInstance.post('/auth/login/', { username, password });
    return res.data;
  },

  async logout(): Promise<{ success: boolean }> {
    const res = await axiosInstance.post('/auth/logout/');
    return res.data;
  },

  async getCurrentUser(): Promise<{ authenticated: boolean; user: User | null }> {
    const res = await axiosInstance.get('/auth/user/');
    return res.data;
  },
};
