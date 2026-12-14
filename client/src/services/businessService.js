import api from './api';

const businessService = {
  getAll:       ()          => api.get('/businesses'),
  getMeta:      ()          => api.get('/businesses/meta'),
  getById:      (id)        => api.get(`/businesses/${id}`),
  create:       (data)      => api.post('/businesses', data),
  update:       (id, data)  => api.put(`/businesses/${id}`, data),
  setDefault:   (id)        => api.patch(`/businesses/${id}/set-default`),
  validate:     (id)        => api.get(`/businesses/validate/${id}`),
};

export default businessService;
