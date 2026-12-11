import {
  createDoctor,
  getDoctorAvailability,
  getDoctorById,
  getPublicDoctorById,
  listDoctors,
  listPublicDoctors,
  updateDoctor,
  updateDoctorSchedule,
} from '../services/doctor.service.js';

export async function getPublicDoctors(req, res) {
  const { doctors, meta } = await listPublicDoctors(req.query);
  res.status(200).json({
    success: true,
    message: 'Public doctor directory retrieved successfully',
    data: { doctors },
    meta,
  });
}

export async function getPublicDoctor(req, res) {
  const doctor = await getPublicDoctorById(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Public doctor profile retrieved successfully',
    data: { doctor },
  });
}

export async function getDoctors(req, res) {
  const { doctors, meta } = await listDoctors(req.query, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Doctors retrieved successfully',
    data: { doctors },
    meta,
  });
}

export async function getDoctor(req, res) {
  const doctor = await getDoctorById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Doctor profile retrieved successfully',
    data: { doctor },
  });
}

export async function postDoctor(req, res) {
  const doctor = await createDoctor(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Doctor profile created successfully',
    data: { doctor },
  });
}

export async function patchDoctor(req, res) {
  const doctor = await updateDoctor(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Doctor profile updated successfully',
    data: { doctor },
  });
}

export async function putDoctorSchedule(req, res) {
  const doctor = await updateDoctorSchedule(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Doctor schedule updated successfully',
    data: { doctor },
  });
}

export async function getDoctorAvailabilityHandler(req, res) {
  const availability = await getDoctorAvailability(req.params.id, req.query.date);
  res.status(200).json({
    success: true,
    message: 'Doctor availability retrieved successfully',
    data: availability,
  });
}
