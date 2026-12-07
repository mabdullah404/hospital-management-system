import {
  createDepartment,
  listDepartments,
  updateDepartment,
} from '../services/department.service.js';

export async function getDepartments(req, res) {
  const { departments, meta } = await listDepartments(req.query, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Departments retrieved successfully',
    data: { departments },
    meta,
  });
}

export async function postDepartment(req, res) {
  const department = await createDepartment(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Department created successfully',
    data: { department },
  });
}

export async function patchDepartment(req, res) {
  const department = await updateDepartment(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Department updated successfully',
    data: { department },
  });
}
