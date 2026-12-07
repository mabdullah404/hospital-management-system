import {
  addEncounterAddendum,
  createEncounter,
  finalizeEncounter,
  getEncounterById,
  listEncounters,
  updateDraftEncounter,
} from '../services/encounter.service.js';

export async function getEncounters(req, res) {
  const { encounters, meta } = await listEncounters(req.query, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Clinical encounters retrieved successfully',
    data: { encounters },
    meta,
  });
}

export async function postEncounter(req, res) {
  const encounter = await createEncounter(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Draft clinical encounter created successfully',
    data: { encounter },
  });
}

export async function getEncounter(req, res) {
  const encounter = await getEncounterById(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Clinical encounter retrieved successfully',
    data: { encounter },
  });
}

export async function patchEncounter(req, res) {
  const encounter = await updateDraftEncounter(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Draft clinical encounter updated successfully',
    data: { encounter },
  });
}

export async function patchFinalizeEncounter(req, res) {
  const encounter = await finalizeEncounter(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Clinical encounter finalized successfully',
    data: { encounter },
  });
}

export async function postEncounterAddendum(req, res) {
  const encounter = await addEncounterAddendum(req.params.id, req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Clinical addendum added successfully',
    data: { encounter },
  });
}
