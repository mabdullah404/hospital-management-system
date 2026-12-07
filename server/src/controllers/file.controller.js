import { getAuthorizedFileDownload } from '../services/fileStorage.service.js';

export async function downloadFile(req, res) {
  const { file, buffer } = await getAuthorizedFileDownload(req.params.fileId, req.user, req.ip);

  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${file.originalName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).send(buffer);
}
