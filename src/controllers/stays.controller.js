import { stayService } from '../services/stay.service.js';
import { recordAudit } from '../services/audit.service.js';

export const list = async (req, res) => res.json({ data: await stayService.list(req.user) });
export const get = async (req, res) => res.json({ data: await stayService.get(req.params.id, req.user) });
export const create = async (req, res) => {
  const stay = await stayService.create(req.body);
  await recordAudit({ actorId: req.user.id, action: 'STAY_CREATED', entity: 'STAY', entityId: stay.id, details: { resident: stay.user?.fullName, roomNumber: stay.room?.number, building: stay.room?.building } });
  res.status(201).json({ data: stay });
};
export const update = async (req, res) => {
  const previous = await stayService.get(req.params.id, req.user);
  const stay = await stayService.update(req.params.id, req.body, req.user);
  const action = previous.status !== stay.status && stay.status === 'COMPLETED' ? 'RESIDENT_CHECKED_OUT' : previous.roomId !== stay.roomId ? 'STAY_ROOM_CHANGED' : 'STAY_UPDATED';
  await recordAudit({ actorId: req.user.id, action, entity: 'STAY', entityId: stay.id, details: { resident: stay.user?.fullName, roomNumber: stay.room?.number, building: stay.room?.building, status: stay.status } });
  res.json({ data: stay });
};
export const remove = async (req, res) => {
  const stay = await stayService.get(req.params.id, req.user);
  await stayService.remove(req.params.id, req.user);
  await recordAudit({ actorId: req.user.id, action: 'STAY_DELETED', entity: 'STAY', entityId: stay.id, details: { resident: stay.user?.fullName, roomNumber: stay.room?.number, building: stay.room?.building } });
  res.status(204).end();
};
