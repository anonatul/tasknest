import type { Request, Response } from 'express';

import { created } from '../../shared/utils/http-response';
import { studentsImportService } from './students.import.service';

export const studentsImportController = async (req: Request, res: Response): Promise<void> => {
  const result = await studentsImportService.import(req.user!.id, req.file);
  created(res, result, 'Students imported');
};
