import {
  createBed,
  createWard,
  listWardsAndBeds,
  updateBedStatus,
  updateWard,
} from '../services/ward.service.js';

export async function getWardsAndBeds(req, res) {
  const result = await listWardsAndBeds(req.query, req.user);
  res.status(200).json({
    success: true,
    message: 'Wards and beds retrieved successfully',
    data: result,
  });
}

export async function postWard(req, res) {
  const ward = await createWard(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Ward created successfully',
    data: { ward },
  });
}

export async function patchWard(req, res) {
  const ward = await updateWard(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Ward updated successfully',
    data: { ward },
  });
}

export async function postBed(req, res) {
  const bed = await createBed(req.params.id, req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Bed created successfully',
    data: { bed },
  });
}

export async function patchBedStatus(req, res) {
  const bed = await updateBedStatus(req.params.bedId, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Bed status updated successfully',
    data: { bed },
  });
}
