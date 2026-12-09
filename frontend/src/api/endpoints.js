import axiosClient from './axiosClient.js';

export const authApi = {
  register: (data) => axiosClient.post('/auth/register', data).then((r) => r.data),
  login: (data) => axiosClient.post('/auth/login', data).then((r) => r.data),
  profile: () => axiosClient.get('/auth/profile').then((r) => r.data),
  me: () => axiosClient.get('/auth/me').then((r) => r.data),
  updatePrefs: (data) => axiosClient.patch('/auth/preferences', data).then((r) => r.data)
};

export const lostItemsApi = {
  create: (formData) =>
    axiosClient
      .post('/lost-items', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data),
  listPublic: (params) => axiosClient.get('/lost-items', { params }).then((r) => r.data),
  myReports: () => axiosClient.get('/lost-items/my-reports').then((r) => r.data),
  getById: (id) => axiosClient.get(`/lost-items/${id}`).then((r) => r.data),
  update: (id, formData) =>
    axiosClient
      .put(`/lost-items/${id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data),
  remove: (id) => axiosClient.delete(`/lost-items/${id}`).then((r) => r.data)
};

export const foundItemsApi = {
  create: (formData) =>
    axiosClient
      .post('/found-items', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data),
  listPublic: (params) => axiosClient.get('/found-items', { params }).then((r) => r.data),
  myReports: () => axiosClient.get('/found-items/my-reports').then((r) => r.data),
  getById: (id) => axiosClient.get(`/found-items/${id}`).then((r) => r.data),
  update: (id, formData) =>
    axiosClient
      .put(`/found-items/${id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data),
  remove: (id) => axiosClient.delete(`/found-items/${id}`).then((r) => r.data)
};

export const dashboardApi = {
  summary: () => axiosClient.get('/dashboard/summary').then((r) => r.data)
};

export const itemsApi = {
  health: () => axiosClient.get('/health').then((r) => r.data),
  safeHubs: () => axiosClient.get('/items/safe-hubs').then((r) => r.data),
  listPublic: (params) => axiosClient.get('/items', { params }).then((r) => r.data),
  listMine: () => axiosClient.get('/items/mine').then((r) => r.data),
  getById: (id) => axiosClient.get(`/items/${id}`).then((r) => r.data),
  create: (formData) =>
    axiosClient
      .post('/items', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data),
  update: (id, data) => axiosClient.patch(`/items/${id}`, data).then((r) => r.data),
  reinvestigate: (id) => axiosClient.post(`/items/${id}/reinvestigate`).then((r) => r.data)
};

export const matchesApi = {
  forItem: (itemId) => axiosClient.get(`/matches/item/${itemId}`).then((r) => r.data),
  dismiss: (matchId) => axiosClient.post(`/matches/${matchId}/dismiss`).then((r) => r.data),
  resolveDuplicate: (clusterId, action) =>
    axiosClient.post(`/matches/duplicates/${clusterId}/resolve`, { action }).then((r) => r.data)
};

export const claimsApi = {
  mine: () => axiosClient.get('/claims/mine').then((r) => r.data),
  create: (data) => axiosClient.post('/claims', data).then((r) => r.data),
  getById: (id) => axiosClient.get(`/claims/${id}`).then((r) => r.data),
  verify: (id, formData) =>
    axiosClient
      .post(`/claims/${id}/verify`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data),
  decide: (id, data) => axiosClient.post(`/claims/${id}/decision`, data).then((r) => r.data),
  postMessage: (id, message) => axiosClient.post(`/claims/${id}/messages`, { message }).then((r) => r.data),
  scheduleHandover: (id, data) => axiosClient.post(`/claims/${id}/handover/schedule`, data).then((r) => r.data),
  confirmHandover: (id, otpCode) =>
    axiosClient.post(`/claims/${id}/handover/confirm`, { otp_code: otpCode }).then((r) => r.data),
  updateRecoveryStatus: (id, data) =>
    axiosClient.patch(`/claims/${id}/recovery-status`, data).then((r) => r.data)
};

export const detectiveApi = {
  investigate: (formData) =>
    axiosClient
      .post('/detective/investigate', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data)
};

export const notificationsApi = {
  list: () => axiosClient.get('/notifications').then((r) => r.data),
  markRead: (id) => axiosClient.patch(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => axiosClient.patch('/notifications/read-all').then((r) => r.data),
  streamTicket: () => axiosClient.post('/notifications/stream-ticket').then((r) => r.data)
};

export const adminApi = {
  queue: () => axiosClient.get('/admin/queue').then((r) => r.data),
  overview: () => axiosClient.get('/admin/overview').then((r) => r.data),
  users: () => axiosClient.get('/admin/users').then((r) => r.data),
  updateUser: (id, data) => axiosClient.patch(`/admin/users/${id}`, data).then((r) => r.data),
  reports: () => axiosClient.get('/admin/reports').then((r) => r.data),
  moderateReport: (id, data) => axiosClient.patch(`/admin/reports/${id}/moderate`, data).then((r) => r.data)
};
