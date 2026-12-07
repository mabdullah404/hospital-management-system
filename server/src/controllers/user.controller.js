import {
  changeUserRole,
  changeUserStatus,
  createUser,
  getUserById,
  listUsers,
  updateUser,
  updateUserPermissions,
} from '../services/user.service.js';

export async function getUsers(req, res) {
  const { users, meta } = await listUsers(req.query);
  res.status(200).json({
    success: true,
    message: 'Users retrieved successfully',
    data: { users },
    meta,
  });
}

export async function getUser(req, res) {
  const user = await getUserById(req.params.id);
  res.status(200).json({
    success: true,
    message: 'User retrieved successfully',
    data: { user },
  });
}

export async function postUser(req, res) {
  const user = await createUser(req.body, req.user.id, req.ip);
  res.status(201).json({
    success: true,
    message: 'User created successfully',
    data: { user },
  });
}

export async function patchUser(req, res) {
  const user = await updateUser(req.params.id, req.body, req.user.id, req.ip);
  res.status(200).json({
    success: true,
    message: 'User updated successfully',
    data: { user },
  });
}

export async function patchUserRole(req, res) {
  const user = await changeUserRole(req.params.id, req.body.role, req.user.id, req.ip);
  res.status(200).json({
    success: true,
    message: 'User role updated successfully',
    data: { user },
  });
}

export async function patchUserPermissions(req, res) {
  const user = await updateUserPermissions(
    req.params.id,
    req.body.canPublishLabResults,
    req.user.id,
    req.ip
  );
  res.status(200).json({
    success: true,
    message: 'User permissions updated successfully',
    data: { user },
  });
}

export async function patchUserStatus(req, res) {
  const user = await changeUserStatus(req.params.id, req.body.isActive, req.user.id, req.ip);
  res.status(200).json({
    success: true,
    message: `User ${req.body.isActive ? 'activated' : 'deactivated'} successfully`,
    data: { user },
  });
}

export async function deleteUser(req, res) {
  const user = await changeUserStatus(req.params.id, false, req.user.id, req.ip);
  res.status(200).json({
    success: true,
    message: 'User deactivated successfully',
    data: { user },
  });
}
