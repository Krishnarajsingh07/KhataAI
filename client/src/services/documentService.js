import api from './api';

const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

const documentService = {
  getAll: (params = {}) => api.get('/documents', { params: cleanParams(params) }),
  getById: (id) => api.get(`/documents/${id}`),

  /**
   * Upload a document. The payload is base64 JSON so the shared axios
   * instance can report upload progress natively.
   * @param {object} data - { data, originalFilename, mimeType, documentType, ... }
   * @param {(percent:number)=>void} [onProgress]
   */
  upload: (data, onProgress) =>
    api.post('/documents', data, {
      onUploadProgress: (event) => {
        if (!onProgress || !event?.total) return;
        onProgress(Math.min(100, Math.round((event.loaded * 100) / event.total)));
      },
    }),

  update: (id, data) => api.patch(`/documents/${id}`, data),
  remove: (id) => api.delete(`/documents/${id}`),

  /** Fetch the raw bytes as a Blob (authenticated — no public URL exists). */
  getBlob: (id) => api.get(`/documents/${id}/content`, { responseType: 'blob' }),
  getDownloadBlob: (id) => api.get(`/documents/${id}/content`, { params: { download: 1 }, responseType: 'blob' }),
};

export default documentService;
