import {
  createAppointment,
  getAppointmentById,
  listAppointments,
  rescheduleAppointment,
  transitionAppointmentStatus,
} from '../services/appointment.service.js';

export async function getAppointments(req, res) {
  const { appointments, meta } = await listAppointments(req.query, req.user);
  res.status(200).json({
    success: true,
    message: 'Appointments retrieved successfully',
    data: { appointments },
    meta,
  });
}

export async function getAppointment(req, res) {
  const appointment = await getAppointmentById(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Appointment retrieved successfully',
    data: { appointment },
  });
}

export async function postAppointment(req, res) {
  const appointment = await createAppointment(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Appointment booked successfully',
    data: { appointment },
  });
}

export async function patchAppointment(req, res) {
  const appointment = await rescheduleAppointment(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Appointment rescheduled successfully',
    data: { appointment },
  });
}

export async function patchAppointmentStatus(req, res) {
  const appointment = await transitionAppointmentStatus(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Appointment status updated successfully',
    data: { appointment },
  });
}
