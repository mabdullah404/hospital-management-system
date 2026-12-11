import {
  fetchHospitalSettings,
  fetchPublicHospitalSettings,
  updateHospitalSettings,
} from '../services/settings.service.js';

export async function getPublicSettings(_req, res) {
  const settings = await fetchPublicHospitalSettings();
  res.status(200).json({
    success: true,
    message: 'Public hospital settings retrieved successfully',
    data: { settings },
  });
}

export async function getSettings(_req, res) {
  const settings = await fetchHospitalSettings();
  res.status(200).json({
    success: true,
    message: 'Hospital settings retrieved successfully',
    data: { settings },
  });
}

export async function patchSettings(req, res) {
  const settings = await updateHospitalSettings(req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Hospital settings updated successfully',
    data: { settings },
  });
}
