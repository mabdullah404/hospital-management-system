import {
  attachFileToLabOrder,
  createLabOrder,
  enterAndPublishLabResults,
  getLabOrderById,
  listLabOrders,
  updateLabOrderStatus,
} from '../services/lab.service.js';

export async function getLabs(req, res) {
  const result = await listLabOrders(req.query, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Laboratory orders retrieved successfully',
    data: result,
  });
}

export async function postLab(req, res) {
  const labOrder = await createLabOrder(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Laboratory order created successfully',
    data: { labOrder },
  });
}

export async function getLab(req, res) {
  const labOrder = await getLabOrderById(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Laboratory order retrieved successfully',
    data: { labOrder },
  });
}

export async function patchLabStatus(req, res) {
  const labOrder = await updateLabOrderStatus(req.params.id, req.body.status, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Laboratory order status updated successfully',
    data: { labOrder },
  });
}

export async function patchLabResults(req, res) {
  const labOrder = await enterAndPublishLabResults(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message:
      req.body.publish === true
        ? 'Laboratory results published successfully'
        : 'Laboratory results saved successfully',
    data: { labOrder },
  });
}

export async function postLabAttachment(req, res) {
  const result = await attachFileToLabOrder(req.params.id, req.file, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Laboratory report attachment uploaded successfully',
    data: result,
  });
}
