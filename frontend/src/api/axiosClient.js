import axios from 'axios';

export const API_BASE = import.meta.env.VITE_API_URL || '';

const axiosClient = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 45000
});

axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('lfd_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && localStorage.getItem('lfd_token')) {
      localStorage.removeItem('lfd_token');
      window.dispatchEvent(new Event('lfd:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function resolveUploadUrl(publicUrl) {
  if (!publicUrl) return '';
  if (publicUrl.startsWith('http')) return publicUrl;
  return `${API_BASE}${publicUrl}`;
}

export default axiosClient;
