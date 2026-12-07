import { createService, listServices, updateService } from '../services/serviceCatalog.service.js';

export async function getServices(req, res) {
  const result = await listServices(req.query);
  res.status(200).json({
    success: true,
    message: 'Services retrieved successfully',
    data: result,
  });
}

export async function postService(req, res) {
  const service = await createService(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Service created successfully',
    data: { service },
  });
}

export async function patchService(req, res) {
  const service = await updateService(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Service updated successfully',
    data: { service },
  });
}
