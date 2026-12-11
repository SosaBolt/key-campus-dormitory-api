import { roomService } from '../services/room.service.js';
import { recordAudit } from '../services/audit.service.js';

export const list = async (req, res) => res.json({ data: await roomService.list(req.user) });
export const get = async (req, res) => res.json({ data: await roomService.get(req.params.id, req.user) });
export const create = async (req, res) => {
  const room = await roomService.create(req.body);
  await recordAudit({ actorId: req.user.id, action: 'ROOM_CREATED', entity: 'ROOM', entityId: room.id, details: { roomNumber: room.number, building: room.building } });
  res.status(201).json({ data: room });
};
export const update = async (req, res) => {
  const room = await roomService.update(req.params.id, req.body);
  await recordAudit({ actorId: req.user.id, action: 'ROOM_UPDATED', entity: 'ROOM', entityId: room.id, details: { roomNumber: room.number, building: room.building, changedFields: Object.keys(req.body) } });
  res.json({ data: room });
};
export const remove = async (req, res) => {
  const room = await roomService.get(req.params.id, req.user);
  await roomService.remove(req.params.id);
  await recordAudit({ actorId: req.user.id, action: 'ROOM_DELETED', entity: 'ROOM', entityId: room.id, details: { roomNumber: room.number, building: room.building } });
  res.status(204).end();
};
