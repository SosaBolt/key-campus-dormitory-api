import { requestService } from '../services/request.service.js';
import { recordAudit } from '../services/audit.service.js';

export const list = async (req, res) => res.json({ data: await requestService.list(req.user) });
export const get = async (req, res) => res.json({ data: await requestService.get(req.params.id, req.user) });
export const create = async (req, res) => {
  const request = await requestService.create(req.body, req.user);
  await recordAudit({ actorId: req.user.id, action: 'REQUEST_CREATED', entity: 'REQUEST', entityId: request.id, details: { title: request.title, priority: request.priority } });
  res.status(201).json({ data: request });
};
export const update = async (req, res) => {
  const previous = await requestService.get(req.params.id, req.user);
  const request = await requestService.update(req.params.id, req.body, req.user);
  const action = previous.status !== request.status ? 'REQUEST_STATUS_CHANGED' : 'REQUEST_UPDATED';
  await recordAudit({ actorId: req.user.id, action, entity: 'REQUEST', entityId: request.id, details: { title: request.title, status: request.status, priority: request.priority } });
  res.json({ data: request });
};
export const remove = async (req, res) => {
  const request = await requestService.get(req.params.id, req.user);
  await requestService.remove(req.params.id, req.user);
  await recordAudit({ actorId: req.user.id, action: 'REQUEST_DELETED', entity: 'REQUEST', entityId: request.id, details: { title: request.title } });
  res.status(204).end();
};
